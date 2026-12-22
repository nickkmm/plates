from __future__ import annotations

import re
from collections import Counter
from collections.abc import Callable
from dataclasses import asdict
from datetime import date

import psycopg
from psycopg import sql
from psycopg.rows import DictRow
from psycopg.types.json import Jsonb

from app.customers import repository as customers_repository
from app.declarations.service import PersonInput, normalized_person
from app.shared.cities import NATIONWIDE, require_city
from app.shared.normalize import _CITY_SPECIFIC_TYPES, clean_plate, normalize_requested_by
from app.shared.normalize_fields import (
    normalize_client_order_number,
    normalize_document_number,
    normalize_email,
    normalize_order_number,
    normalize_phone,
    normalize_receipt_number,
    normalize_vehicle_code,
)
from app.shared.normalize_text import fold, upper_text

Connection = psycopg.Connection[DictRow]
Normalizer = Callable[[str | None], str | None]

NOT_CITIES = frozenset({
    "EMPLEADO", "GARANTIA", "MOTOCARRO", "PTO. V", "RANGO", "REEMPLAZO", "REMOLQUE", "REMOLQUE / NO DESCONTAR",
    "REPETIDA", "REPOSICION",
})
_PLATE_TEXT = re.compile(r"[A-Z]{3}\d{2}[A-Z0-9]")
MISTYPED_ORDER_DATES = {date(9, 8, 19): date(2026, 8, 19)}

COLUMNS: dict[str, dict[str, Normalizer]] = {
    "production_orders": {
        "order_number": normalize_order_number,
        "receipt_number": normalize_receipt_number,
        "tracking_number": upper_text,
        "client_order_number": normalize_client_order_number,
        "dispatched_by": upper_text,
        "received_by": upper_text,
    },
    "plates": {"plate_number": lambda value: clean_plate(value or "") or None, "vehicle_brand": upper_text},
    "customers": {
        "phone": normalize_phone,
        "email": normalize_email,
        "address": upper_text,
        "neighborhood": upper_text,
        "municipality": require_city,
    },
    "ownership_cards": {
        "engine_number": normalize_vehicle_code,
        "chassis_number": normalize_vehicle_code,
        "transit_license": normalize_vehicle_code,
        "registered_in": require_city,
        "vehicle_brand": upper_text,
    },
    "declaration_cards": {
        "engine_number": normalize_vehicle_code,
        "chassis_number": normalize_vehicle_code,
        "transit_license": normalize_vehicle_code,
        "registered_in": require_city,
        "vehicle_brand": upper_text,
    },
    "customer_pedido_lines": {"city": require_city},
    "blank_preparations": {"prepared_by": upper_text},
    "order_deliveries": {
        "received_by_name": upper_text,
        "received_by_document": lambda value: normalize_document_number(None, value),
    },
}


def _is_not_a_city(value: str) -> bool:
    folded = fold(value)
    return folded in NOT_CITIES or folded.isdigit() or _PLATE_TEXT.fullmatch(folded) is not None


def _set(conn: Connection, table: str, row_id: int, column: str, old: object, new: object) -> None:
    conn.execute(
        sql.SQL("UPDATE {} SET {} = %s WHERE id = %s").format(sql.Identifier(table), sql.Identifier(column)),
        (new, row_id),
    )
    conn.execute(
        "INSERT INTO data_normalization_changes (table_name, row_id, column_name, old_value, new_value) "
        "VALUES (%s, %s, %s, %s, %s)",
        (table, row_id, column, None if old is None else str(old), None if new is None else str(new)),
    )


def _normalize_column(conn: Connection, table: str, column: str, normalize: Normalizer, unresolved: Counter[str]) -> None:
    query = sql.SQL("SELECT id, {column} AS value FROM {table} WHERE {column} IS NOT NULL ORDER BY id")
    for row in conn.execute(query.format(column=sql.Identifier(column), table=sql.Identifier(table))).fetchall():
        try:
            normalized = normalize(row["value"])
        except ValueError:
            unresolved[f"{table}.{column}"] += 1
            continue
        if normalized != row["value"]:
            _set(conn, table, row["id"], column, row["value"], normalized)


def _normalize_plate_cities(conn: Connection, unresolved: Counter[str]) -> None:
    for row in conn.execute("SELECT id, city, plate_type FROM plates WHERE city IS NOT NULL ORDER BY id").fetchall():
        if _is_not_a_city(row["city"]):
            city = None if row["plate_type"] in _CITY_SPECIFIC_TYPES else NATIONWIDE
        else:
            try:
                city = require_city(row["city"])
            except ValueError:
                unresolved["plates.city"] += 1
                continue
        if city != row["city"]:
            _set(conn, "plates", row["id"], "city", row["city"], city)


def _normalize_documents(conn: Connection, unresolved: Counter[str]) -> None:
    rows = conn.execute(
        "SELECT id, document_type, document_number FROM customers WHERE document_number IS NOT NULL ORDER BY id"
    ).fetchall()
    for row in rows:
        try:
            number = normalize_document_number(row["document_type"], row["document_number"])
        except ValueError:
            unresolved["customers.document_number"] += 1
            continue
        if number != row["document_number"]:
            _set(conn, "customers", row["id"], "document_number", row["document_number"], number)


def _normalize_owner_data(conn: Connection) -> None:
    fields = tuple(asdict(PersonInput()))
    for row in conn.execute("SELECT id, owner_data FROM declaration_cards ORDER BY id").fetchall():
        old = row["owner_data"] or {}
        person = PersonInput(**{name: str(old.get(name) or "") for name in fields})
        new = old | {name: value for name, value in asdict(normalized_person(person)).items() if name in old}
        if new != old:
            _set(conn, "declaration_cards", row["id"], "owner_data", old, Jsonb(new))


def _link_orders_to_customers(conn: Connection) -> None:
    rows = conn.execute("SELECT id, requested_by FROM production_orders WHERE customer_id IS NULL ORDER BY id").fetchall()
    for row in rows:
        name = row["requested_by"]
        if not any(ch.isalpha() for ch in name):
            continue
        customer_id = customers_repository.resolve_or_create_customer(conn, normalize_requested_by(name))
        _set(conn, "production_orders", row["id"], "customer_id", None, customer_id)
        customers_repository.relink_plates(conn, order_id=row["id"])


def _copy_customer_names(conn: Connection) -> None:
    rows = conn.execute(
        "SELECT o.id, o.requested_by, c.name FROM production_orders o JOIN customers c ON c.id = o.customer_id "
        "WHERE o.requested_by <> c.name ORDER BY o.id"
    ).fetchall()
    for row in rows:
        _set(conn, "production_orders", row["id"], "requested_by", row["requested_by"], row["name"])


def _fix_order_dates(conn: Connection) -> None:
    for wrong, right in MISTYPED_ORDER_DATES.items():
        for row in conn.execute("SELECT id FROM production_orders WHERE order_date = %s", (wrong,)).fetchall():
            _set(conn, "production_orders", row["id"], "order_date", wrong, right)


def normalize_stored_data(conn: Connection) -> Counter[str]:
    unresolved: Counter[str] = Counter()
    for table, columns in COLUMNS.items():
        for column, normalize in columns.items():
            _normalize_column(conn, table, column, normalize, unresolved)
    _normalize_plate_cities(conn, unresolved)
    _normalize_documents(conn, unresolved)
    _normalize_owner_data(conn)
    _link_orders_to_customers(conn)
    _copy_customer_names(conn)
    _fix_order_dates(conn)
    return unresolved
