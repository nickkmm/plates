"""production_orders.production_status / production_order_events /
order_deliveries reads/writes.

Every order moves pending -> in_progress -> ready -> delivered (English
identifiers; the Spanish labels belong to the web layer), and every change
is recorded as one `production_order_events` row. This module is only the
data layer; the transition rules live in app/production/service.py.

See app/shared/db.py for the module-wide connection/transaction
contract that applies to every function here.
"""

from __future__ import annotations

from collections.abc import Collection
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

import psycopg
from psycopg.rows import DictRow, class_row

from app.shared.normalize import clean_plate

# production_orders.production_status values, in the order an order moves
# through them.
STATUS_PENDING = "pending"
STATUS_IN_PROGRESS = "in_progress"
STATUS_READY = "ready"
STATUS_DELIVERED = "delivered"
PRODUCTION_STATUSES = (STATUS_PENDING, STATUS_IN_PROGRESS, STATUS_READY, STATUS_DELIVERED)
# Still on the production floor (sorted oldest first on the board).
ACTIVE_STATUSES = (STATUS_PENDING, STATUS_IN_PROGRESS, STATUS_READY)


@dataclass
class ProductionOrderSummary:
    """One order as the production board lists it.

    `plate_count` is the sum of `quantity` over the non-voided plates (0 when
    there are none). `plates` is built like OrderSummary.plates (same
    placeholders, NULL for an order with no plates at all).
    `status_changed_at` is the latest event's time, or the order's
    created_at while it has no events.
    """

    id: int
    order_number: str
    order_date: date
    requested_by: str
    delivery_date: date | None
    production_status: str
    plate_count: int
    plates: str | None
    declaration_ids: list[int]
    status_changed_at: datetime | None


@dataclass
class ProductionEvent:
    """One `production_order_events` row, with the username of who made the
    change (None when user_id is NULL)."""

    from_status: str
    to_status: str
    username: str | None
    created_at: datetime


@dataclass
class ProductionOrderCard:
    """One order as the production orders API lists it. `plates` holds the
    non-voided plates by id, each {"plate_number", "plate_type"} ([] when there
    are none); `status_changed_at` as in ProductionOrderSummary."""

    id: int
    order_number: str
    order_date: date
    requested_by: str
    delivery_date: date | None
    production_status: str
    plates: list[dict[str, Any]]
    has_declaration: bool
    status_changed_at: datetime | None


@dataclass
class ProductionOrderRecord:
    """One order's header as the production detail shows it: no prices,
    payment or receipt."""

    id: int
    order_number: str
    order_date: date
    requested_by: str
    delivery_date: date | None
    client_order_number: str | None
    tracking_number: str | None
    notes: str | None
    received_by: str | None
    production_status: str
    status_changed_at: datetime | None
    declaration_ids: list[int]


@dataclass
class OrderDelivery:
    """The active (non-voided) `order_deliveries` row of an order, with the
    username of who delivered it (None when delivered_by is NULL)."""

    id: int
    received_by_name: str
    received_by_document: str | None
    signature_key: str
    delivered_by: str | None
    delivered_at: datetime


@dataclass
class ProductionPlate:
    """One plate of an order as the production detail shows it (no price)."""

    id: int
    plate_type: str
    plate_number: str | None
    plate_to: str | None
    quantity: int
    city: str | None
    reason: str | None
    vehicle_brand: str | None
    is_voided: bool
    is_plate_annulled: bool
    is_batch_replacement: bool


# An order whose plates are ALL voided (an annulled order) is left off the
# board; an order with no plates at all is kept.
_NOT_FULLY_VOIDED = """(
    NOT EXISTS (SELECT 1 FROM plates vp WHERE vp.order_id = o.id)
    OR EXISTS (SELECT 1 FROM plates vp WHERE vp.order_id = o.id AND NOT COALESCE(vp.is_voided, false))
)"""


# The latest event's time, or the order's created_at while it has no events.
_STATUS_CHANGED_AT = """COALESCE(
    (SELECT max(e.created_at) FROM production_order_events e WHERE e.order_id = o.id),
    o.created_at
)"""


def _query_condition(query: str) -> tuple[str, list[Any]]:
    """The WHERE condition (and its params) of a non-blank board search: the
    order_number contains it, or any plate number contains it cleaned like
    normalize.clean_plate."""
    return (
        "(o.order_number ILIKE %s OR EXISTS ("
        "SELECT 1 FROM plates qp WHERE qp.order_id = o.id AND qp.plate_number ILIKE %s))",
        [f"%{query.strip()}%", f"%{clean_plate(query)}%"],
    )


def list_production_orders(
    conn: psycopg.Connection[DictRow], *, status: str | None, query: str | None = None, limit: int = 200,
) -> list[ProductionOrderSummary]:
    """Orders for the production board, fully voided orders excluded.

    `status` keeps one production_status (None = every status). A non-blank
    `query` keeps the orders whose order_number contains it (stripped,
    case-insensitive) or with any plate whose number contains it cleaned
    like normalize.clean_plate ("abc 123" finds ABC123). Active statuses come
    oldest first (the queue to work through); delivered and "all" newest
    first.
    """
    where = [_NOT_FULLY_VOIDED]
    params: list[Any] = []
    if status is not None:
        where.append("o.production_status = %s")
        params.append(status)
    if query and query.strip():
        condition, condition_params = _query_condition(query)
        where.append(condition)
        params.extend(condition_params)
    direction = "ASC" if status in ACTIVE_STATUSES else "DESC"
    with conn.cursor(row_factory=class_row(ProductionOrderSummary)) as cur:
        cur.execute(
            f"""
            SELECT o.id, o.order_number, o.order_date, o.requested_by, o.delivery_date,
                   o.production_status,
                   COALESCE(SUM(p.quantity) FILTER (WHERE NOT COALESCE(p.is_voided, false)), 0)
                       AS plate_count,
                   string_agg(
                       CASE
                           WHEN p.id IS NULL THEN NULL  -- LEFT JOIN phantom row: no plate at all
                           WHEN p.plate_number IS NOT NULL THEN p.plate_number
                           WHEN p.is_batch_replacement THEN 'reposición'
                           WHEN p.is_voided THEN 'anulada'
                           ELSE 'sin placa'
                       END, ', ' ORDER BY p.id) AS plates,
                   COALESCE(
                       (SELECT array_agg(d.id ORDER BY d.id) FROM declarations d
                        WHERE d.production_order_id = o.id),
                       '{{}}'
                   ) AS declaration_ids,
                   {_STATUS_CHANGED_AT} AS status_changed_at
            FROM production_orders o
            LEFT JOIN plates p ON p.order_id = o.id
            WHERE {' AND '.join(where)}
            GROUP BY o.id
            ORDER BY o.order_date {direction}, o.id {direction}
            LIMIT %s
            """,
            (*params, limit),
        )
        return cur.fetchall()


def search_production_orders(
    conn: psycopg.Connection[DictRow], *, statuses: Collection[str] | None, customer: str | None,
    customer_id: int | None, delivery_from: date | None, delivery_to: date | None, query: str | None,
    delivered_since: datetime, limit: int = 200,
) -> list[ProductionOrderCard]:
    """Orders for the production orders API, fully voided orders excluded.

    `statuses` keeps those production_status values (None = every status).
    `customer` keeps the orders whose requested_by contains it (stripped,
    case-insensitive); `customer_id` keeps those linked to that customer.
    `delivery_from` / `delivery_to` are inclusive bounds on
    delivery_date; with either one, orders without a delivery_date are left
    out. `query` searches like list_production_orders. A delivered order is
    kept only when its status_changed_at is at or after `delivered_since`
    (naive UTC). Oldest first when `statuses` holds only active statuses,
    newest first otherwise.
    """
    where = [_NOT_FULLY_VOIDED, f"(o.production_status <> %s OR {_STATUS_CHANGED_AT} >= %s)"]
    params: list[Any] = [STATUS_DELIVERED, delivered_since]
    if statuses is not None:
        where.append("o.production_status = ANY(%s)")
        params.append(list(statuses))
    if customer and customer.strip():
        where.append("o.requested_by ILIKE %s")
        params.append(f"%{customer.strip()}%")
    if customer_id is not None:
        where.append("o.customer_id = %s")
        params.append(customer_id)
    if delivery_from is not None:
        where.append("o.delivery_date >= %s")
        params.append(delivery_from)
    if delivery_to is not None:
        where.append("o.delivery_date <= %s")
        params.append(delivery_to)
    if query and query.strip():
        condition, condition_params = _query_condition(query)
        where.append(condition)
        params.extend(condition_params)
    active_only = statuses is not None and all(s in ACTIVE_STATUSES for s in statuses)
    direction = "ASC" if active_only else "DESC"
    with conn.cursor(row_factory=class_row(ProductionOrderCard)) as cur:
        cur.execute(
            f"""
            SELECT o.id, o.order_number, o.order_date, o.requested_by, o.delivery_date,
                   o.production_status,
                   COALESCE(
                       (SELECT json_agg(json_build_object(
                                'plate_number', p.plate_number, 'plate_type', p.plate_type) ORDER BY p.id)
                        FROM plates p WHERE p.order_id = o.id AND NOT COALESCE(p.is_voided, false)),
                       '[]'::json
                   ) AS plates,
                   EXISTS (SELECT 1 FROM declarations d WHERE d.production_order_id = o.id) AS has_declaration,
                   {_STATUS_CHANGED_AT} AS status_changed_at
            FROM production_orders o
            WHERE {' AND '.join(where)}
            ORDER BY o.order_date {direction}, o.id {direction}
            LIMIT %s
            """,
            (*params, limit),
        )
        return cur.fetchall()


def get_production_order(conn: psycopg.Connection[DictRow], order_id: int) -> ProductionOrderRecord | None:
    """The order's header for the production detail, or None when it does not
    exist (a fully voided order is still returned)."""
    with conn.cursor(row_factory=class_row(ProductionOrderRecord)) as cur:
        cur.execute(
            f"""
            SELECT o.id, o.order_number, o.order_date, o.requested_by, o.delivery_date,
                   o.client_order_number, o.tracking_number, o.notes, o.received_by, o.production_status,
                   {_STATUS_CHANGED_AT} AS status_changed_at,
                   COALESCE(
                       (SELECT array_agg(d.id ORDER BY d.id) FROM declarations d
                        WHERE d.production_order_id = o.id),
                       '{{}}'
                   ) AS declaration_ids
            FROM production_orders o
            WHERE o.id = %s
            """,
            (order_id,),
        )
        return cur.fetchone()


def list_production_plates(conn: psycopg.Connection[DictRow], order_id: int) -> list[ProductionPlate]:
    """Every plate of the order by id, voided ones included."""
    with conn.cursor(row_factory=class_row(ProductionPlate)) as cur:
        cur.execute(
            """
            SELECT id, plate_type, plate_number, plate_to, quantity, city, reason, vehicle_brand,
                   COALESCE(is_voided, false) AS is_voided,
                   COALESCE(is_plate_annulled, false) AS is_plate_annulled,
                   COALESCE(is_batch_replacement, false) AS is_batch_replacement
            FROM plates
            WHERE order_id = %s
            ORDER BY id
            """,
            (order_id,),
        )
        return cur.fetchall()


def count_by_production_status(
    conn: psycopg.Connection[DictRow], *, delivered_since: datetime | None = None,
) -> dict[str, int]:
    """How many orders are in each status (every PRODUCTION_STATUSES key, 0
    when none), with the same fully-voided exclusion as
    list_production_orders. With `delivered_since` (naive UTC), a delivered
    order counts only when its status changed at or after it, as in
    search_production_orders."""
    where = [_NOT_FULLY_VOIDED]
    params: list[Any] = []
    if delivered_since is not None:
        where.append(f"(o.production_status <> %s OR {_STATUS_CHANGED_AT} >= %s)")
        params.extend([STATUS_DELIVERED, delivered_since])
    counts = dict.fromkeys(PRODUCTION_STATUSES, 0)
    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT o.production_status, count(*) AS n
            FROM production_orders o
            WHERE {' AND '.join(where)}
            GROUP BY o.production_status
            """,
            params,
        )
        for row in cur.fetchall():
            counts[row["production_status"]] = int(row["n"])
    return counts


def count_orders_by_date(conn: psycopg.Connection[DictRow], days: Collection[date]) -> dict[date, int]:
    """How many orders have each of `days` as their order_date (0 when none),
    fully voided orders excluded."""
    counts = dict.fromkeys(days, 0)
    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT o.order_date, count(*) AS n
            FROM production_orders o
            WHERE o.order_date = ANY(%s) AND {_NOT_FULLY_VOIDED}
            GROUP BY o.order_date
            """,
            (list(days),),
        )
        for row in cur.fetchall():
            counts[row["order_date"]] = int(row["n"])
    return counts


def count_overdue_orders(conn: psycopg.Connection[DictRow], today: date) -> int:
    """How many undelivered orders have a delivery_date before `today`, fully
    voided orders excluded."""
    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT count(*) AS n
            FROM production_orders o
            WHERE o.production_status <> %s AND o.delivery_date < %s AND {_NOT_FULLY_VOIDED}
            """,
            (STATUS_DELIVERED, today),
        )
        row = cur.fetchone()
        assert row is not None, "an aggregate without GROUP BY always yields a row"
        return int(row["n"])


def undelivered_plates(conn: psycopg.Connection[DictRow]) -> tuple[int, int]:
    """(plates, orders) still to deliver: the summed quantity of the live
    plates (neither voided nor annulled) of undelivered orders, and how many
    orders they belong to."""
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT COALESCE(SUM(p.quantity), 0) AS plates, count(DISTINCT o.id) AS orders
            FROM production_orders o
            JOIN plates p ON p.order_id = o.id
            WHERE o.production_status <> %s
              AND p.is_voided IS NOT TRUE AND p.is_plate_annulled IS NOT TRUE
            """,
            (STATUS_DELIVERED,),
        )
        row = cur.fetchone()
        assert row is not None, "an aggregate without GROUP BY always yields a row"
        return int(row["plates"]), int(row["orders"])


def get_production_status(conn: psycopg.Connection[DictRow], order_id: int) -> str | None:
    """The order's production_status, or None when the order does not exist."""
    with conn.cursor() as cur:
        cur.execute("SELECT production_status FROM production_orders WHERE id = %s", (order_id,))
        row = cur.fetchone()
        return None if row is None else str(row["production_status"])


def set_production_status(
    conn: psycopg.Connection[DictRow], order_id: int, *, from_status: str, to_status: str,
    user_id: int | None,
) -> bool:
    """Move the order from `from_status` to `to_status` and record the event.

    The UPDATE only matches while the order is still in `from_status`, so a
    change someone else made in the meantime is never overwritten: then
    nothing is written and this returns False.
    """
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE production_orders SET production_status = %s WHERE id = %s AND production_status = %s",
            (to_status, order_id, from_status),
        )
        if cur.rowcount != 1:
            return False
        cur.execute(
            "INSERT INTO production_order_events (order_id, from_status, to_status, user_id) "
            "VALUES (%s, %s, %s, %s)",
            (order_id, from_status, to_status, user_id),
        )
    return True


def list_production_events(conn: psycopg.Connection[DictRow], order_id: int) -> list[ProductionEvent]:
    """The order's status history, oldest first."""
    with conn.cursor(row_factory=class_row(ProductionEvent)) as cur:
        cur.execute(
            """
            SELECT e.from_status, e.to_status, u.username, e.created_at
            FROM production_order_events e
            LEFT JOIN users u ON u.id = e.user_id
            WHERE e.order_id = %s
            ORDER BY e.created_at, e.id
            """,
            (order_id,),
        )
        return cur.fetchall()


@dataclass
class RecentProductionEvent:
    """One status change with its order's number, for an activity feed."""

    order_id: int
    order_number: str
    from_status: str
    to_status: str
    username: str | None
    created_at: datetime


def recent_production_events(conn: psycopg.Connection[DictRow], limit: int) -> list[RecentProductionEvent]:
    """The latest status changes of every order, newest first."""
    with conn.cursor(row_factory=class_row(RecentProductionEvent)) as cur:
        cur.execute(
            """
            SELECT e.order_id, o.order_number, e.from_status, e.to_status, u.username, e.created_at
            FROM production_order_events e
            JOIN production_orders o ON o.id = e.order_id
            LEFT JOIN users u ON u.id = e.user_id
            ORDER BY e.created_at DESC, e.id DESC
            LIMIT %s
            """,
            (limit,),
        )
        return cur.fetchall()


@dataclass
class ProductionOrderRef:
    """An order's number and production status, for a screen that links to it."""

    id: int
    order_number: str
    production_status: str


def production_order_refs(
    conn: psycopg.Connection[DictRow], order_ids: Collection[int],
) -> dict[int, ProductionOrderRef]:
    """{order_id: ProductionOrderRef} for several orders in one query (missing
    ids are simply absent); {} without querying for an empty input."""
    if not order_ids:
        return {}
    with conn.cursor(row_factory=class_row(ProductionOrderRef)) as cur:
        cur.execute(
            "SELECT id, order_number, production_status FROM production_orders WHERE id = ANY(%s)",
            (list(order_ids),),
        )
        return {ref.id: ref for ref in cur.fetchall()}


def production_statuses_for_orders(
    conn: psycopg.Connection[DictRow], order_ids: Collection[int],
) -> dict[int, str]:
    """{order_id: production_status} for several orders in one query (missing
    ids are simply absent); {} without querying for an empty input."""
    if not order_ids:
        return {}
    with conn.cursor() as cur:
        cur.execute(
            "SELECT id, production_status FROM production_orders WHERE id = ANY(%s)",
            (list(order_ids),),
        )
        return {row["id"]: row["production_status"] for row in cur.fetchall()}


def insert_delivery(
    conn: psycopg.Connection[DictRow], order_id: int, *, received_by_name: str,
    received_by_document: str | None, signature_key: str, user_id: int | None,
) -> None:
    """Record a signed delivery of the order. Raises UniqueViolation when the
    order already has an active one (order_deliveries_active_order_idx)."""
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO order_deliveries "
            "(production_order_id, received_by_name, received_by_document, signature_key, delivered_by) "
            "VALUES (%s, %s, %s, %s, %s)",
            (order_id, received_by_name, received_by_document, signature_key, user_id),
        )


def get_active_delivery(conn: psycopg.Connection[DictRow], order_id: int) -> OrderDelivery | None:
    """The order's non-voided delivery, or None when it has none."""
    with conn.cursor(row_factory=class_row(OrderDelivery)) as cur:
        cur.execute(
            """
            SELECT d.id, d.received_by_name, d.received_by_document, d.signature_key,
                   u.username AS delivered_by, d.delivered_at
            FROM order_deliveries d
            LEFT JOIN users u ON u.id = d.delivered_by
            WHERE d.production_order_id = %s AND d.voided_at IS NULL
            """,
            (order_id,),
        )
        return cur.fetchone()


def void_active_delivery(conn: psycopg.Connection[DictRow], order_id: int, *, user_id: int | None) -> bool:
    """Void the order's non-voided delivery (the stored file is kept); False
    when it had none."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE order_deliveries SET voided_at = now(), voided_by = %s "
            "WHERE production_order_id = %s AND voided_at IS NULL",
            (user_id, order_id),
        )
        return cur.rowcount > 0


def has_any_delivery(conn: psycopg.Connection[DictRow], order_id: int) -> bool:
    """Whether the order has any order_deliveries row, active or voided."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT EXISTS (SELECT 1 FROM order_deliveries WHERE production_order_id = %s) AS found",
            (order_id,),
        )
        row = cur.fetchone()
        return bool(row and row["found"])
