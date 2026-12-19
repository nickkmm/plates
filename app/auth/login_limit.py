"""The per-username login limit of POST /api/auth/login (app/auth/api.py).

LOGIN_MAX_FAILURES failed attempts for a username within LOGIN_WINDOW lock
it: the next attempts answer 429 without checking the password, and are
recorded as failed too, so the lock lasts until LOGIN_WINDOW passes without
new attempts. A successful login resets the count. Unknown usernames are
counted the same way. Every attempt is a login_attempts row with the client
IP (app/shared/api.py::client_ip), though the app keeps no per-IP limit: that
one is plates-proxy's (deploy/nginx/nginx.conf). Old rows are not pruned.

Opens its own connections, like app/auth/login.py::authenticate.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from app.auth import repository
from app.shared import db

LOGIN_MAX_FAILURES = 15
LOGIN_WINDOW = timedelta(minutes=15)
MSG_TOO_MANY_ATTEMPTS = "Demasiados intentos. Espera 15 minutos o pídele a un administrador que revise tu cuenta."


def is_locked(username: str, now: datetime) -> bool:
    """True when `username` has LOGIN_MAX_FAILURES failures since
    max(now - LOGIN_WINDOW, its latest successful attempt). `now` is naive UTC."""
    with db.get_conn() as conn:
        failures = repository.count_recent_login_failures(conn, username, now - LOGIN_WINDOW)
    return failures >= LOGIN_MAX_FAILURES


def record_attempt(username: str, ip: str | None, *, succeeded: bool, now: datetime) -> None:
    """Record one login attempt and commit."""
    with db.get_conn() as conn:
        repository.insert_login_attempt(conn, username=username, ip=ip, succeeded=succeeded, attempted_at=now)
        conn.commit()
