"""Production-status business rules: moving an order one step through
pending -> in_progress -> ready -> delivered, or one step back. No Flask.

The data layer is app/production/repository.py. Takes an open `conn` and never
commits/rolls back (same contract as app/shared/db.py).

**Optimistic concurrency**: the caller passes the status the person SAW
(`expected_status`, e.g. from the board they clicked on). The change only
happens while the order is still in that status -- checked first, then
enforced again by repository.set_production_status's conditional UPDATE -- so two
people clicking at once never move an order two steps: the second gets the
"cambió mientras tanto" ValueError and nothing changes.

**Who may make each step** is decided from permission codes by may_advance /
may_undo, used by the JSON API (app/production/api.py) and mirrored by the
Next.js board (frontend/src/features/production/steps.ts): production.manage makes every step;
production.deliver only marks a ready order delivered and undoes that
delivery. The transition functions themselves take no role.

The API's list filters are parsed here too (search_orders), as is the
advance/undo type of each recorded event (event_type). The delivery block of
a delivered order (order_delivery) and the Spanish status labels
(PRODUCTION_STATUS_LABELS) live here so the production and orders APIs, the
orders export and the Jinja pages share them.
"""

from __future__ import annotations

from collections.abc import Collection
from dataclasses import dataclass
from datetime import UTC, date, datetime, time

import psycopg
from psycopg.rows import DictRow

from app.production import repository
from app.production.repository import (
    PRODUCTION_STATUSES,
    STATUS_DELIVERED,
    STATUS_IN_PROGRESS,
    STATUS_PENDING,
    STATUS_READY,
)
from app.shared.timezones import BOGOTA_TZ

MSG_ORDER_NOT_FOUND = "La orden no existe."
MSG_ALREADY_DELIVERED = "La orden ya fue entregada."
MSG_NOT_STARTED = "La orden todavía no ha empezado."
MSG_STATUS_CHANGED = (
    "El estado de la orden cambió mientras tanto. Revisa el estado actual e inténtalo de nuevo."
)
MSG_INVALID_STATUS_FILTER = "El estado del filtro no es válido. Elige uno de la lista."
MSG_INVALID_DATE_FILTER = "La fecha del filtro no es válida. Usa el formato AAAA-MM-DD."
MSG_INVALID_CUSTOMER_FILTER = "El cliente no es válido."
MSG_DELIVERED_WITH_SIGNATURE = "Este pedido ya se entregó con firma; no se puede eliminar."

MANAGE_PERMISSION = "production.manage"
DELIVER_PERMISSION = "production.deliver"

EVENT_ADVANCE = "advance"
EVENT_UNDO = "undo"

# The label every screen shows for each status.
PRODUCTION_STATUS_LABELS = {
    STATUS_PENDING: "Por realizar",
    STATUS_IN_PROGRESS: "En realización",
    STATUS_READY: "Lista para entregar",
    STATUS_DELIVERED: "Entregada",
}


class InvalidFilterError(ValueError):
    """A filter of search_orders is not valid; the message is the Spanish one
    for the staff."""


@dataclass
class TimelineEvent:
    """One recorded status change with its direction (EVENT_ADVANCE or
    EVENT_UNDO)."""

    type: str
    from_status: str
    to_status: str
    username: str | None
    created_at: datetime


@dataclass
class DeliveryInfo:
    """The delivery of a delivered order. `legacy` is true when it was
    delivered without an active signed delivery: then every other field is
    None and `has_signature` false."""

    legacy: bool
    received_by_name: str | None
    received_by_document: str | None
    delivered_at: datetime | None
    delivered_by: str | None
    has_signature: bool


def may_advance(status: str, permissions: Collection[str]) -> bool:
    """Whether someone holding `permissions` may move an order forward from
    `status`: production.manage makes every step, production.deliver only
    ready -> delivered."""
    if MANAGE_PERMISSION in permissions:
        return True
    return status == STATUS_READY and DELIVER_PERMISSION in permissions


def may_undo(status: str, permissions: Collection[str]) -> bool:
    """Whether someone holding `permissions` may undo the step that left an
    order in `status`: production.manage undoes every step,
    production.deliver only a delivery."""
    if MANAGE_PERMISSION in permissions:
        return True
    return status == STATUS_DELIVERED and DELIVER_PERMISSION in permissions


def next_status(status: str) -> str | None:
    """The status after `status`; None after delivered or for an unknown one."""
    if status not in PRODUCTION_STATUSES:
        return None
    index = PRODUCTION_STATUSES.index(status) + 1
    return PRODUCTION_STATUSES[index] if index < len(PRODUCTION_STATUSES) else None


def previous_status(status: str) -> str | None:
    """The status before `status`; None before pending or for an unknown one."""
    if status not in PRODUCTION_STATUSES:
        return None
    index = PRODUCTION_STATUSES.index(status) - 1
    return PRODUCTION_STATUSES[index] if index >= 0 else None


def _move_order(
    conn: psycopg.Connection[DictRow], order_id: int, user_id: int | None, *,
    current: str, expected_status: str, target: str | None,
) -> str:
    """Shared tail of advance_order/revert_order: the stale-status checks and
    the conditional update. `target` is the status to move to (None when
    `expected_status` has no neighbour in that direction)."""
    if current != expected_status or target is None:
        raise ValueError(MSG_STATUS_CHANGED)
    if not repository.set_production_status(
        conn, order_id, from_status=expected_status, to_status=target, user_id=user_id,
    ):
        raise ValueError(MSG_STATUS_CHANGED)
    return target


def advance_order(
    conn: psycopg.Connection[DictRow], order_id: int, user_id: int | None, *, expected_status: str,
) -> str:
    """Move the order one step forward and return its new status.

    Raises ValueError (Spanish message for the staff) when the order does
    not exist, when `expected_status` is delivered, or when the order is no
    longer in `expected_status` (someone else moved it) -- in every case
    nothing changes.
    """
    current = repository.get_production_status(conn, order_id)
    if current is None:
        raise ValueError(MSG_ORDER_NOT_FOUND)
    if expected_status == STATUS_DELIVERED:
        raise ValueError(MSG_ALREADY_DELIVERED)
    return _move_order(
        conn, order_id, user_id, current=current, expected_status=expected_status,
        target=next_status(expected_status),
    )


def revert_order(
    conn: psycopg.Connection[DictRow], order_id: int, user_id: int | None, *, expected_status: str,
) -> str:
    """Move the order one step back (undo) and return its new status.

    Same checks as advance_order, except that pending (nothing to undo)
    raises "todavía no ha empezado"; reverting delivered -> ready is allowed,
    to undo a delivery marked by mistake, and voids its signed delivery row
    (the signature file is kept).
    """
    current = repository.get_production_status(conn, order_id)
    if current is None:
        raise ValueError(MSG_ORDER_NOT_FOUND)
    if expected_status == STATUS_PENDING:
        raise ValueError(MSG_NOT_STARTED)
    target = _move_order(
        conn, order_id, user_id, current=current, expected_status=expected_status,
        target=previous_status(expected_status),
    )
    if expected_status == STATUS_DELIVERED:
        repository.void_active_delivery(conn, order_id, user_id=user_id)
    return target


def deliver_order(
    conn: psycopg.Connection[DictRow], order_id: int, user_id: int | None, *, expected_status: str,
    received_by_name: str, received_by_document: str | None, signature_key: str,
) -> str:
    """Move a ready order to delivered and record who received it and their
    signature (`signature_key`, an already stored PNG), both through `conn`
    so they share one transaction. Returns the new status.

    Raises ValueError (Spanish message) when `expected_status` is not ready
    or the order is no longer in it; psycopg's UniqueViolation when the order
    already has an active delivery. Either way the caller rolls back.
    """
    current = repository.get_production_status(conn, order_id)
    if current is None:
        raise ValueError(MSG_ORDER_NOT_FOUND)
    if expected_status == STATUS_DELIVERED:
        raise ValueError(MSG_ALREADY_DELIVERED)
    if expected_status != STATUS_READY:
        raise ValueError(MSG_STATUS_CHANGED)
    target = _move_order(
        conn, order_id, user_id, current=current, expected_status=expected_status, target=STATUS_DELIVERED,
    )
    repository.insert_delivery(
        conn, order_id, received_by_name=received_by_name, received_by_document=received_by_document,
        signature_key=signature_key, user_id=user_id,
    )
    return target


def has_delivery(conn: psycopg.Connection[DictRow], order_id: int) -> bool:
    """Whether the order was ever delivered with a signature (an active or a
    voided order_deliveries row): such an order can't be deleted or
    replaced (MSG_DELIVERED_WITH_SIGNATURE)."""
    return repository.has_any_delivery(conn, order_id)


def order_delivery(conn: psycopg.Connection[DictRow], order_id: int, production_status: str) -> DeliveryInfo | None:
    """The delivery block of an order in `production_status`: None unless
    delivered; its active signed delivery, or the legacy block when it was
    delivered without one."""
    if production_status != STATUS_DELIVERED:
        return None
    delivery = repository.get_active_delivery(conn, order_id)
    if delivery is None:
        return DeliveryInfo(
            legacy=True, received_by_name=None, received_by_document=None, delivered_at=None,
            delivered_by=None, has_signature=False,
        )
    return DeliveryInfo(
        legacy=False, received_by_name=delivery.received_by_name,
        received_by_document=delivery.received_by_document, delivered_at=delivery.delivered_at,
        delivered_by=delivery.delivered_by, has_signature=True,
    )


def event_type(from_status: str, to_status: str) -> str:
    """EVENT_ADVANCE when the event moved the order one step forward,
    EVENT_UNDO otherwise."""
    return EVENT_ADVANCE if to_status == next_status(from_status) else EVENT_UNDO


def timeline(conn: psycopg.Connection[DictRow], order_id: int) -> list[TimelineEvent]:
    """The order's status history, oldest first, each event with its type."""
    return [
        TimelineEvent(
            type=event_type(e.from_status, e.to_status), from_status=e.from_status,
            to_status=e.to_status, username=e.username, created_at=e.created_at,
        )
        for e in repository.list_production_events(conn, order_id)
    ]


def _parse_date(value: str | None) -> date | None:
    """A YYYY-MM-DD filter (None when blank); InvalidFilterError otherwise."""
    if value is None or not value.strip():
        return None
    try:
        return date.fromisoformat(value.strip())
    except ValueError:
        raise InvalidFilterError(MSG_INVALID_DATE_FILTER) from None


def _parse_statuses(value: str | None) -> list[str] | None:
    """A comma-separated status filter (None when blank); InvalidFilterError
    when any value is not in PRODUCTION_STATUSES."""
    if value is None or not value.strip():
        return None
    statuses = [part.strip() for part in value.split(",")]
    if any(status not in PRODUCTION_STATUSES for status in statuses):
        raise InvalidFilterError(MSG_INVALID_STATUS_FILTER)
    return statuses


def _parse_customer_id(value: str | None) -> int | None:
    """A customer id filter (None when blank); InvalidFilterError unless it is
    a whole number of 1 or more."""
    if value is None or not value.strip():
        return None
    text = value.strip()
    if not (text.isascii() and text.isdigit()) or int(text) < 1:
        raise InvalidFilterError(MSG_INVALID_CUSTOMER_FILTER)
    return int(text)


def bogota_day_start(day: date) -> datetime:
    """00:00 of `day` in Colombia, as a stored (naive UTC) timestamp."""
    return datetime.combine(day, time.min, tzinfo=BOGOTA_TZ).astimezone(UTC).replace(tzinfo=None)


def count_orders_by_date(conn: psycopg.Connection[DictRow], days: Collection[date]) -> dict[date, int]:
    """How many orders, fully voided ones excluded, have each of `days` as
    their order date."""
    return repository.count_orders_by_date(conn, days)


def count_overdue_orders(conn: psycopg.Connection[DictRow], today: date) -> int:
    """How many undelivered orders should have been delivered before `today`."""
    return repository.count_overdue_orders(conn, today)


def undelivered_plates(conn: psycopg.Connection[DictRow]) -> tuple[int, int]:
    """(plates, orders) still to deliver (repository.undelivered_plates)."""
    return repository.undelivered_plates(conn)


def board_counts(conn: psycopg.Connection[DictRow], today: date) -> dict[str, int]:
    """How many orders each board column holds: every status, and delivered
    only for the orders delivered `today` (a Colombia day)."""
    return repository.count_by_production_status(conn, delivered_since=bogota_day_start(today))


def recent_events(conn: psycopg.Connection[DictRow], limit: int) -> list[repository.RecentProductionEvent]:
    """The latest status changes of every order, newest first."""
    return repository.recent_production_events(conn, limit)


def search_orders(
    conn: psycopg.Connection[DictRow], *, status: str | None, customer: str | None, customer_id: str | None,
    delivery_from: str | None, delivery_to: str | None, q: str | None, delivered_since: str | None,
) -> list[repository.ProductionOrderCard]:
    """The production orders API list, from its raw query parameters (blank =
    absent). `status` is one status or several separated by commas; the
    dates are YYYY-MM-DD; `customer_id` is an exact customers id. A delivered order is listed only when it changed
    status on or after `delivered_since` (a Colombia day, today by default).
    Raises InvalidFilterError on an unknown status, a bad date or a bad
    customer id."""
    statuses = _parse_statuses(status)
    since = _parse_date(delivered_since) or datetime.now(BOGOTA_TZ).date()
    return repository.search_production_orders(
        conn, statuses=statuses, customer=customer, customer_id=_parse_customer_id(customer_id),
        delivery_from=_parse_date(delivery_from),
        delivery_to=_parse_date(delivery_to), query=q, delivered_since=bogota_day_start(since),
    )
