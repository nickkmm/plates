from __future__ import annotations

import psycopg
from psycopg import sql
from psycopg.rows import DictRow

from app.shared.change_log import log_change

Connection = psycopg.Connection[DictRow]

CUSTOMER_REFERENCES = (
    ("production_orders", "customer_id"),
    ("ownership_cards", "customer_id"),
    ("declarations", "gestor_id"),
    ("declaration_cards", "customer_id"),
    ("customer_pedidos", "customer_id"),
    ("customer_aliases", "customer_id"),
    ("customers", "parent_customer_id"),
    ("users", "customer_id"),
)


def lock_for_merge(conn: Connection, kept_id: int, merged_id: int) -> None:
    conn.execute("SELECT id FROM customers WHERE id = ANY(%s) ORDER BY id FOR UPDATE", ([kept_id, merged_id],))


def has_portal_users(conn: Connection, customer_id: int) -> bool:
    return conn.execute("SELECT 1 FROM users WHERE customer_id = %s LIMIT 1", (customer_id,)).fetchone() is not None


def move_references(conn: Connection, *, kept_id: int, merged_id: int, changed_by: int) -> None:
    conn.execute(
        "INSERT INTO data_normalization_changes (table_name, row_id, column_name, old_value, new_value, changed_by) "
        "SELECT 'production_orders', id, 'customer_id', %s, %s, %s FROM production_orders WHERE customer_id = %s",
        (str(merged_id), str(kept_id), changed_by, merged_id),
    )
    for table, column in CUSTOMER_REFERENCES:
        conn.execute(
            sql.SQL("UPDATE {table} SET {column} = %s WHERE {column} = %s").format(
                table=sql.Identifier(table), column=sql.Identifier(column),
            ),
            (kept_id, merged_id),
        )


def delete_merged(conn: Connection, *, kept_id: int, merged_id: int, changed_by: int) -> None:
    row = conn.execute(
        "SELECT name, to_jsonb(c)::text AS snapshot FROM customers c WHERE id = %s", (merged_id,),
    ).fetchone()
    assert row is not None, "the merged customer is locked"
    log_change(
        conn, "customers", merged_id, "merged_into", row["snapshot"], kept_id, changed_by=changed_by,
    )
    conn.execute("DELETE FROM customers WHERE id = %s", (merged_id,))
    conn.execute(
        "INSERT INTO customer_aliases (name, customer_id) VALUES (%s, %s) "
        "ON CONFLICT (name) DO UPDATE SET customer_id = EXCLUDED.customer_id",
        (row["name"], kept_id),
    )
