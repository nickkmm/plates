"""Shared setup helpers for tests/web/test_*.py route-integration tests --
moved out of the old tests/web/test_app.py (Fase 1d step 10 test-file
split) so test_login.py, test_records.py
and test_roles.py can all import them without
duplicating. Plain functions, not fixtures -- import them
explicitly, e.g. `from tests.web._helpers import make_row, _insert_order`.

The tests that use them need a real Postgres connection
(`db_conn`/`clean_db`, see tests/conftest.py). `db_conn` and the Flask
route each check out their OWN separate connection from the pool, so any
setup done through `db_conn` must be committed BEFORE the route is hit, or
the route's connection won't see it yet (both run at READ COMMITTED).
Reading state back through `db_conn` afterward needs no extra commit."""

from __future__ import annotations

from collections.abc import Iterable
from datetime import date, datetime, timedelta

from werkzeug.security import generate_password_hash

from app.auth import repository as auth_repository
from app.orders import repository as orders_repository
from app.shared.models import ExtractedRow
from app.shared.timezones import utc_now
from app.shared.tokens import ACCESS_COOKIE, decode_access_token, issue_access_token
from app.web.navigation import NAV_ITEMS


def log_in(client, username: str, password: str):
    """POST /api/auth/login (the API the Next.js login page calls), which
    leaves both token cookies on the client."""
    return client.post(
        "/api/auth/login",
        json={"username": username, "password": password},
        headers={"X-Requested-With": "XMLHttpRequest"},
    )


def log_in_without_permissions(client, conn, username: str = "nopermsuser", password: str = "nopermspass123"):
    """Sign in a user whose only role opens nothing: `/` then renders the 403
    no_permissions.html page, the one Flask page that still includes
    _nav.html (its logout form and its CSRF token)."""
    auth_repository.create_role(conn, name="no_permissions", label="Sin permisos", permissions=[])
    auth_repository.create_user(conn, username=username, password_hash=generate_password_hash(password),
                                roles=["no_permissions"])
    conn.commit()
    assert log_in(client, username, password).status_code == 200


def nav_links(client) -> list[tuple[str, str]]:
    """The (path, label) of each NAV_ITEMS entry the client's permissions
    open, as _inject_permissions filters them for _nav.html: no Flask page
    shows the nav to a user with permissions any more."""
    permissions = set(client.get("/api/auth/me").get_json()["permissions"])
    return [(path, label) for path, label, permission, _active in NAV_ITEMS if permission in permissions]


def set_access_token(client, user_id: int, username: str, perms: Iterable[str], now: datetime | None = None) -> str:
    """Put an access token issued at `now` (default: now) on the client, the
    way login does. A `now` more than 5 minutes ago gives an expired token."""
    token = issue_access_token(user_id, username, perms, now or utc_now())
    client.set_cookie(ACCESS_COOKIE, token, path="/")
    return token


def expire_access_token(client) -> None:
    """Replace the client's access token with the same claims issued 6
    minutes ago, as if the user had waited past its 5-minute lifetime: the
    next page goes through /api/auth/refresh/continue."""
    cookie = client.get_cookie(ACCESS_COOKIE)
    assert cookie is not None
    claims = decode_access_token(cookie.value, utc_now())
    set_access_token(client, claims.user_id, claims.username, claims.perms, now=utc_now() - timedelta(minutes=6))


def make_row(**overrides: object) -> ExtractedRow:
    defaults: dict[str, object] = {
        "order_number": "1",
        "order_date": date(2026, 1, 1),
        "requested_by": "PEDRO",
        "plate_type": "CARRO PARTICULAR",
    }
    defaults.update(overrides)
    return ExtractedRow(**defaults)


def _insert_order(conn, *, order_number: str, order_date, requested_by: str) -> int:
    """Back-compat shim for this file's many "just need an order header to
    exist" setup calls -- see the identical helper (and its full rationale)
    in tests/core/db/_helpers.py."""
    return orders_repository.insert_order(
        conn,
        row=ExtractedRow(order_number=order_number, order_date=order_date, requested_by=requested_by,
                          plate_type="MOTO PARTICULAR"),
        customer_id=None,
        created_by=None,
    )
