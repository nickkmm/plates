from __future__ import annotations

import psycopg
from psycopg.rows import DictRow


def log_change(
    conn: psycopg.Connection[DictRow], table: str, row_id: int, column: str, old: object, new: object, *,
    changed_by: int | None,
) -> None:
    conn.execute(
        "INSERT INTO data_normalization_changes (table_name, row_id, column_name, old_value, new_value, changed_by) "
        "VALUES (%s, %s, %s, %s, %s, %s)",
        (table, row_id, column, None if old is None else str(old), None if new is None else str(new), changed_by),
    )
