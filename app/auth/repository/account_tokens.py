from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

import psycopg
from psycopg.rows import DictRow, class_row


@dataclass
class AccountTokenRecord:
    id: int
    user_id: int
    expires_at: datetime
    used_at: datetime | None


def insert_account_token(
    conn: psycopg.Connection[DictRow],
    *,
    user_id: int,
    kind: str,
    token_hash: str,
    created_at: datetime,
    expires_at: datetime,
    created_by: int | None,
) -> None:
    conn.execute(
        """
        INSERT INTO account_tokens (user_id, kind, token_hash, created_at, expires_at, created_by)
        VALUES (%s, %s, %s, %s, %s, %s)
        """,
        (user_id, kind, token_hash, created_at, expires_at, created_by),
    )


def get_account_token_for_update(conn: psycopg.Connection[DictRow], token_hash: str) -> AccountTokenRecord | None:
    with conn.cursor(row_factory=class_row(AccountTokenRecord)) as cur:
        cur.execute(
            "SELECT id, user_id, expires_at, used_at FROM account_tokens WHERE token_hash = %s FOR UPDATE",
            (token_hash,),
        )
        return cur.fetchone()


def mark_account_token_used(conn: psycopg.Connection[DictRow], token_id: int, now: datetime) -> None:
    conn.execute("UPDATE account_tokens SET used_at = %s WHERE id = %s", (now, token_id))


def expire_account_tokens(conn: psycopg.Connection[DictRow], user_id: int, now: datetime) -> None:
    conn.execute(
        "UPDATE account_tokens SET expires_at = %(now)s "
        "WHERE user_id = %(user_id)s AND used_at IS NULL AND expires_at > %(now)s",
        {"user_id": user_id, "now": now},
    )


def users_with_unused_invitation(
    conn: psycopg.Connection[DictRow], user_ids: list[int], invitation_kind: str,
) -> set[int]:
    cur = conn.execute(
        """
        SELECT user_id FROM account_tokens WHERE user_id = ANY(%s) AND kind = %s
        GROUP BY user_id HAVING count(used_at) = 0
        """,
        (user_ids, invitation_kind),
    )
    return {row["user_id"] for row in cur.fetchall()}


def count_account_tokens_for_user(
    conn: psycopg.Connection[DictRow], user_id: int, kind: str, since: datetime,
) -> int:
    return _count(conn.execute(
        "SELECT count(*) AS n FROM account_tokens WHERE user_id = %s AND kind = %s AND created_at > %s",
        (user_id, kind, since),
    ))


def count_account_tokens_created_by(
    conn: psycopg.Connection[DictRow], created_by: int, kind: str, since: datetime,
) -> int:
    return _count(conn.execute(
        "SELECT count(*) AS n FROM account_tokens WHERE created_by = %s AND kind = %s AND created_at > %s",
        (created_by, kind, since),
    ))


def _count(cur: psycopg.Cursor[DictRow]) -> int:
    row = cur.fetchone()
    assert row is not None, "SELECT count(*) always yields a row"
    return int(row["n"])
