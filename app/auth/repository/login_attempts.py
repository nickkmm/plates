"""login_attempts reads/writes -- backs the per-username login limit of
app/auth/login_limit.py.

See app/shared/db.py for the module-wide connection/transaction
contract that applies to every function here.
"""

from __future__ import annotations

from datetime import datetime

import psycopg
from psycopg.rows import DictRow


def insert_login_attempt(
    conn: psycopg.Connection[DictRow], *, username: str, ip: str | None, succeeded: bool, attempted_at: datetime
) -> None:
    """Record one login attempt (attempted_at is naive UTC)."""
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO login_attempts (username, ip, succeeded, attempted_at) VALUES (%s, %s, %s, %s)",
            (username, ip, succeeded, attempted_at),
        )


def last_successful_logins(conn: psycopg.Connection[DictRow], usernames: list[str]) -> dict[str, datetime]:
    """The latest successful attempt (naive UTC) of each username that has
    one; usernames without a success are left out."""
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT username, max(attempted_at) AS last_login_at FROM login_attempts
            WHERE username = ANY(%s) AND succeeded
            GROUP BY username
            """,
            (usernames,),
        )
        return {row["username"]: row["last_login_at"] for row in cur.fetchall()}


def count_recent_login_failures(conn: psycopg.Connection[DictRow], username: str, since: datetime) -> int:
    """The username's failed attempts after both `since` and its latest
    successful attempt: a success resets the count."""
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT count(*) AS n FROM login_attempts
            WHERE username = %s AND NOT succeeded
              AND attempted_at > GREATEST(
                  %s,
                  (SELECT max(attempted_at) FROM login_attempts WHERE username = %s AND succeeded)
              )
            """,
            (username, since, username),
        )
        row = cur.fetchone()
        assert row is not None, "SELECT count(*) always yields a row"
        return int(row["n"])
