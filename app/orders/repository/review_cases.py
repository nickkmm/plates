from __future__ import annotations

from collections.abc import Collection
from dataclasses import dataclass, field
from datetime import date

import psycopg
from psycopg.rows import DictRow, class_row

Connection = psycopg.Connection[DictRow]

_VALID_ORDER_NUMBER = "^[1-9][0-9]{0,5}$"


@dataclass
class DoubtfulNumber:
    order_number: str
    is_valid: bool
    order_ids: list[int]


@dataclass
class CasePlate:
    id: int
    order_id: int
    plate_type: str
    plate_number: str | None
    plate_to: str | None
    quantity: int
    city: str | None
    is_voided: bool


@dataclass
class CaseOrder:
    id: int
    order_number: str
    order_date: date
    customer: str
    plates: list[CasePlate] = field(default_factory=list)


@dataclass
class CaseCustomer:
    id: int
    name: str
    type: str | None
    document_type: str | None
    document_number: str | None
    phone: str | None
    email: str | None
    municipality: str | None
    company: str | None
    order_count: int
    last_order_date: date | None


@dataclass
class Decision:
    case_key: str
    fingerprint: str
    decision: str


_SELECT_PLATE = (
    "SELECT p.id, p.order_id, p.plate_type, p.plate_number, p.plate_to, p.quantity, p.city, "
    "COALESCE(p.is_voided, false) AS is_voided FROM plates p JOIN production_orders o ON o.id = p.order_id"
)


def lock_review(conn: Connection) -> None:
    conn.execute("SELECT pg_advisory_xact_lock(hashtext('review_cases'))")


def doubtful_order_numbers(conn: Connection) -> list[DoubtfulNumber]:
    with conn.cursor(row_factory=class_row(DoubtfulNumber)) as cur:
        cur.execute(
            "SELECT order_number, order_number ~ %(valid)s AS is_valid, "
            "array_agg(id ORDER BY order_date, id) AS order_ids FROM production_orders "
            "GROUP BY order_number HAVING order_number !~ %(valid)s OR count(*) > 1 "
            "ORDER BY is_valid, length(order_number), order_number",
            {"valid": _VALID_ORDER_NUMBER},
        )
        return cur.fetchall()


def doubtful_plates(conn: Connection, cities: Collection[str], hinted: Collection[int]) -> list[CasePlate]:
    with conn.cursor(row_factory=class_row(CasePlate)) as cur:
        cur.execute(
            f"{_SELECT_PLATE} WHERE (p.city <> '' AND p.city <> ALL(%s)) OR p.id = ANY(%s) ORDER BY o.order_date, p.id",
            (list(cities), list(hinted)),
        )
        return cur.fetchall()


def plates_by_id(conn: Connection, plate_ids: Collection[int]) -> list[CasePlate]:
    with conn.cursor(row_factory=class_row(CasePlate)) as cur:
        cur.execute(f"{_SELECT_PLATE} WHERE p.id = ANY(%s) ORDER BY o.order_date, p.id", (list(plate_ids),))
        return cur.fetchall()


def case_orders(conn: Connection, order_ids: Collection[int]) -> dict[int, CaseOrder]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT id, order_number, order_date, requested_by AS customer FROM production_orders WHERE id = ANY(%s)",
            (list(order_ids),),
        )
        orders = {row["id"]: CaseOrder(**row) for row in cur.fetchall()}
    with conn.cursor(row_factory=class_row(CasePlate)) as cur:
        cur.execute(f"{_SELECT_PLATE} WHERE p.order_id = ANY(%s) ORDER BY p.id", (list(order_ids),))
        for plate in cur.fetchall():
            orders[plate.order_id].plates.append(plate)
    return orders


def case_customers(conn: Connection, customer_ids: Collection[int]) -> dict[int, CaseCustomer]:
    with conn.cursor(row_factory=class_row(CaseCustomer)) as cur:
        cur.execute(
            "SELECT c.id, c.name, c.type, c.document_type, c.document_number, c.phone, c.email, c.municipality, "
            "parent.name AS company, count(o.id) AS order_count, max(o.order_date) AS last_order_date "
            "FROM customers c LEFT JOIN customers parent ON parent.id = c.parent_customer_id "
            "LEFT JOIN production_orders o ON o.customer_id = c.id "
            "WHERE c.id = ANY(%s) GROUP BY c.id, parent.name",
            (list(customer_ids),),
        )
        return {customer.id: customer for customer in cur.fetchall()}


def review_notes(conn: Connection) -> tuple[dict[str, str], dict[str, Decision]]:
    rows = conn.execute(
        "SELECT case_key, h.hint, d.fingerprint, d.decision "
        "FROM review_hints h FULL JOIN review_decisions d USING (case_key)"
    ).fetchall()
    hints = {row["case_key"]: row["hint"] for row in rows if row["hint"] is not None}
    decisions = {
        row["case_key"]: Decision(row["case_key"], row["fingerprint"], row["decision"])
        for row in rows if row["decision"] is not None
    }
    return hints, decisions


def save_decision(conn: Connection, decision: Decision, *, decided_by: int) -> None:
    conn.execute(
        "INSERT INTO review_decisions (case_key, fingerprint, decision, decided_by) VALUES (%s, %s, %s, %s) "
        "ON CONFLICT (case_key) DO UPDATE SET fingerprint = EXCLUDED.fingerprint, decision = EXCLUDED.decision, "
        "decided_by = EXCLUDED.decided_by, decided_at = now()",
        (decision.case_key, decision.fingerprint, decision.decision, decided_by),
    )


def delete_decision(conn: Connection, case_key: str) -> None:
    conn.execute("DELETE FROM review_decisions WHERE case_key = %s", (case_key,))


def set_order_number(conn: Connection, order_id: int, order_number: str) -> None:
    conn.execute("UPDATE production_orders SET order_number = %s WHERE id = %s", (order_number, order_id))


def set_plate_city(conn: Connection, plate_id: int, city: str) -> None:
    conn.execute("UPDATE plates SET city = %s WHERE id = %s", (city, plate_id))


def set_plate_quantity(conn: Connection, plate_id: int, quantity: int) -> None:
    conn.execute("UPDATE plates SET quantity = %s WHERE id = %s", (quantity, plate_id))


def order_snapshot(conn: Connection, order_id: int) -> str | None:
    row = conn.execute(
        "SELECT (to_jsonb(o) || jsonb_build_object('plates', "
        "COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id) FROM plates p WHERE p.order_id = o.id), '[]')))::text "
        "AS snapshot FROM production_orders o WHERE o.id = %s",
        (order_id,),
    ).fetchone()
    return row["snapshot"] if row else None
