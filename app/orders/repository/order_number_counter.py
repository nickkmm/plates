from __future__ import annotations

import psycopg
from psycopg.rows import DictRow

Connection = psycopg.Connection[DictRow]


def _returned_number(cur: psycopg.Cursor[DictRow]) -> int | None:
    row = cur.fetchone()
    return None if row is None else row["last_number"]


def take_next_order_number(conn: Connection) -> int | None:
    return _returned_number(conn.execute(
        "UPDATE order_number_counter SET last_number = last_number + 1, updated_at = now() RETURNING last_number"
    ))


def last_order_number(conn: Connection) -> int | None:
    return _returned_number(conn.execute("SELECT last_number FROM order_number_counter"))


def create_order_number_counter(conn: Connection, last_number: int) -> bool:
    cur = conn.execute(
        "INSERT INTO order_number_counter (last_number) VALUES (%s) ON CONFLICT DO NOTHING RETURNING last_number",
        (last_number,),
    )
    return _returned_number(cur) is not None


def advance_order_number_counter(conn: Connection, last_number: int) -> bool:
    cur = conn.execute(
        "UPDATE order_number_counter SET last_number = %(last)s, updated_at = now() "
        "WHERE last_number < %(last)s RETURNING last_number",
        {"last": last_number},
    )
    return _returned_number(cur) is not None


def distinct_order_numbers(conn: Connection) -> list[str]:
    return [row["order_number"] for row in conn.execute("SELECT DISTINCT order_number FROM production_orders")]
