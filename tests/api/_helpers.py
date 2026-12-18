"""Request and setup helpers shared by the tests/api modules.

The tests that use the setup helpers need a real Postgres connection
(`db_conn`/`clean_db`, see tests/conftest.py). `db_conn` and the Flask
route each check out their OWN separate connection from the pool, so any
setup done through `db_conn` must be committed BEFORE the route is hit, or
the route's connection won't see it yet (both run at READ COMMITTED).
Reading state back through `db_conn` afterward needs no extra commit."""

from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime, timedelta

from werkzeug.security import generate_password_hash

from app.auth import repository as auth_repository
from app.shared.timezones import utc_now
from app.shared.tokens import ACCESS_COOKIE, decode_access_token, issue_access_token

XHR = {"X-Requested-With": "XMLHttpRequest"}


def api_post(client, path, **kwargs):
    """POST with the X-Requested-With header every state-changing API call needs."""
    headers = {**XHR, **kwargs.pop("headers", {})}
    return client.post(path, headers=headers, **kwargs)


def api_login(client, username, password):
    return api_post(client, "/api/auth/login", json={"username": username, "password": password})


def log_in(client, username: str, password: str):
    """POST /api/auth/login (the API the Next.js login page calls), which
    leaves both token cookies on the client."""
    return api_login(client, username, password)


def log_in_without_permissions(client, conn, username: str = "nopermsuser", password: str = "nopermspass123"):
    """Sign in a user whose only role opens nothing."""
    auth_repository.create_role(conn, name="no_permissions", label="Sin permisos", permissions=[])
    auth_repository.create_user(conn, username=username, password_hash=generate_password_hash(password),
                                roles=["no_permissions"])
    conn.commit()
    assert log_in(client, username, password).status_code == 200


def permissions(client) -> set[str]:
    """The permissions of the client's access token, as GET /api/auth/me
    answers them (what the Next.js shell builds its nav from)."""
    resp = client.get("/api/auth/me")
    assert resp.status_code == 200
    return set(resp.get_json()["permissions"])


def set_access_token(
    client, user_id: int, username: str, perms: Iterable[str], now: datetime | None = None, path: str = "/api"
) -> str:
    """Put an access token issued at `now` (default: now) on the client, at
    `path` (default: `/api`, the way login does). A `now` more than 5 minutes
    ago gives an expired token."""
    token = issue_access_token(user_id, username, perms, now or utc_now())
    client.set_cookie(ACCESS_COOKIE, token, path=path)
    return token


def expire_access_token(client) -> None:
    """Replace the client's access token with the same claims issued 6
    minutes ago, as if the user had waited past its 5-minute lifetime."""
    cookie = client.get_cookie(ACCESS_COOKIE, path="/api")
    assert cookie is not None
    claims = decode_access_token(cookie.value, utc_now())
    set_access_token(client, claims.user_id, claims.username, claims.perms, now=utc_now() - timedelta(minutes=6))
