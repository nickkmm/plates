"""Integration tests of the portal accounts (issue #171): the `cid` claim of
a portal user's token, the forced password change (`must_change_password`
and PUT /api/auth/me/password) and the per-username login limit
(app/auth/login_limit.py).

Needs a real Postgres connection (`clean_db`/`db_conn`). Nothing in the
app creates portal users or sets the flag yet, so the tests write those
columns directly.
"""

from __future__ import annotations

from datetime import timedelta

import jwt
from werkzeug.security import generate_password_hash

from app.auth import repository
from app.shared.timezones import utc_now
from tests.api._helpers import XHR, api_login, api_post
from tests.conftest import PRODUCCION_PASSWORD, PRODUCCION_USERNAME, TEST_PASSWORD, TEST_USERNAME

PORTAL_USERNAME = "portaluser"
PORTAL_PASSWORD = "portalpass123"
NEW_PASSWORD = "nueva-clave-segura"
MSG_TOO_MANY_ATTEMPTS = "Demasiados intentos. Espera 15 minutos o pídele a un administrador que revise tu cuenta."


def _assert_error(resp, status: int, code: str) -> None:
    assert resp.status_code == status
    assert resp.get_json()["error"]["code"] == code


def _access_payload(client) -> dict:
    cookie = client.get_cookie("access_token", path="/api")
    assert cookie is not None
    return jwt.decode(cookie.value, options={"verify_signature": False})


def _portal_user(conn) -> tuple[int, int]:
    """A customer and a user linked to it holding `customer` and
    `production` (which has records.view): (customer_id, user_id)."""
    with conn.cursor() as cur:
        cur.execute("INSERT INTO customers (name) VALUES ('MUVA') RETURNING id")
        row = cur.fetchone()
        assert row is not None
        customer_id = row["id"]
    user_id = repository.create_user(
        conn, username=PORTAL_USERNAME, password_hash=generate_password_hash(PORTAL_PASSWORD),
        roles=["customer", "production"],
    )
    with conn.cursor() as cur:
        cur.execute("UPDATE users SET customer_id = %s WHERE id = %s", (customer_id, user_id))
    conn.commit()
    return customer_id, user_id


def _flag(conn, username: str) -> None:
    user = repository.get_user_by_username(conn, username)
    assert user is not None
    assert repository.set_must_change_password(conn, user.id, True)
    conn.commit()


def _change_password(client, body, headers=XHR):
    return client.put("/api/auth/me/password", json=body, headers=headers)


class TestPortalUser:
    def test_token_carries_cid_and_staff_endpoints_refuse_it(self, client, db_conn):
        customer_id, user_id = _portal_user(db_conn)
        resp = api_login(client, PORTAL_USERNAME, PORTAL_PASSWORD)
        assert resp.status_code == 200
        assert "portal.pedidos" in resp.get_json()["permissions"]
        assert "records.view" in resp.get_json()["permissions"]
        assert _access_payload(client)["cid"] == customer_id

        orders = client.get("/api/orders")
        _assert_error(orders, 403, "portal_user")
        assert orders.get_json()["error"]["message"] == (
            "Esta cuenta es del portal de clientes y no puede abrir esta sección."
        )
        _assert_error(client.get("/api/dashboard"), 403, "portal_user")

        me = client.get("/api/auth/me")
        assert me.status_code == 200
        assert me.get_json()["customer"] == {"id": customer_id, "name": "MUVA"}
        assert me.get_json()["user"] == {"id": user_id, "username": PORTAL_USERNAME}

    def test_refresh_keeps_cid(self, client, db_conn):
        customer_id, _ = _portal_user(db_conn)
        api_login(client, PORTAL_USERNAME, PORTAL_PASSWORD)
        assert api_post(client, "/api/auth/refresh").status_code == 200
        assert _access_payload(client)["cid"] == customer_id

    def test_staff_token_has_no_cid(self, client, clean_db):
        api_login(client, TEST_USERNAME, TEST_PASSWORD)
        payload = _access_payload(client)
        assert "cid" not in payload and "pwc" not in payload
        me = client.get("/api/auth/me").get_json()
        assert me["customer"] is None
        assert me["must_change_password"] is False


class TestForcedPasswordChange:
    def test_flagged_user_is_blocked_until_the_change(self, client, db_conn):
        _flag(db_conn, PRODUCCION_USERNAME)
        login = api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD)
        assert login.status_code == 200
        assert login.get_json()["must_change_password"] is True
        assert _access_payload(client)["pwc"] is True
        old_refresh = client.get_cookie("refresh_token", path="/api/auth")
        assert old_refresh is not None

        blocked = client.get("/api/orders")
        _assert_error(blocked, 403, "password_change_required")
        assert blocked.get_json()["error"]["message"] == "Debes cambiar tu contraseña antes de continuar."
        me = client.get("/api/auth/me")
        assert me.status_code == 200
        assert me.get_json()["must_change_password"] is True

        resp = _change_password(client, {"current_password": PRODUCCION_PASSWORD, "new_password": NEW_PASSWORD})
        assert resp.status_code == 200
        assert resp.get_json()["must_change_password"] is False
        assert "pwc" not in _access_payload(client)
        assert client.get("/api/orders").status_code == 200
        assert repository.get_user_by_username(db_conn, PRODUCCION_USERNAME).must_change_password is False

        # The refresh token from before the change was revoked.
        client.set_cookie("refresh_token", old_refresh.value, path="/api/auth")
        _assert_error(api_post(client, "/api/auth/refresh"), 401, "not_authenticated")

        assert api_login(client, PRODUCCION_USERNAME, NEW_PASSWORD).status_code == 200
        _assert_error(api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD), 401, "invalid_credentials")

    def test_logout_works_while_flagged(self, client, db_conn):
        _flag(db_conn, PRODUCCION_USERNAME)
        api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD)
        assert api_post(client, "/api/auth/logout").status_code == 204

    def test_wrong_current_password_is_400(self, client, db_conn):
        api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD)
        resp = _change_password(client, {"current_password": "no-es-esta", "new_password": NEW_PASSWORD})
        _assert_error(resp, 400, "invalid_fields")
        assert resp.get_json()["error"]["fields"] == {"current_password": "La contraseña actual no es correcta."}

    def test_short_new_password_is_400(self, client, db_conn):
        api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD)
        resp = _change_password(client, {"current_password": PRODUCCION_PASSWORD, "new_password": "corta"})
        _assert_error(resp, 400, "invalid_fields")
        assert resp.get_json()["error"]["fields"] == {
            "new_password": "La contraseña debe tener al menos 10 caracteres."
        }

    def test_bad_body_is_400_invalid_body(self, client, clean_db):
        api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD)
        for body in ([], {"current_password": PRODUCCION_PASSWORD}, {"current_password": 1, "new_password": "x"},
                     {"current_password": PRODUCCION_PASSWORD, "new_password": NEW_PASSWORD, "extra": 1}):
            _assert_error(_change_password(client, body), 400, "invalid_body")

    def test_without_a_token_is_401(self, client, clean_db):
        resp = _change_password(client, {"current_password": PRODUCCION_PASSWORD, "new_password": NEW_PASSWORD})
        _assert_error(resp, 401, "not_authenticated")

    def test_without_the_header_is_403(self, client, clean_db):
        api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD)
        resp = _change_password(
            client, {"current_password": PRODUCCION_PASSWORD, "new_password": NEW_PASSWORD}, headers={}
        )
        _assert_error(resp, 403, "missing_requested_with")

    def test_portal_user_may_change_the_password(self, client, db_conn):
        _portal_user(db_conn)
        api_login(client, PORTAL_USERNAME, PORTAL_PASSWORD)
        resp = _change_password(client, {"current_password": PORTAL_PASSWORD, "new_password": NEW_PASSWORD})
        assert resp.status_code == 200


def _fail(client, username: str, times: int) -> None:
    for _ in range(times):
        _assert_error(api_login(client, username, "wrong-password"), 401, "invalid_credentials")


class TestLoginLimit:
    def test_the_16th_attempt_is_429_even_with_the_right_password(self, client, clean_db):
        _fail(client, PRODUCCION_USERNAME, 15)
        resp = api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD)
        _assert_error(resp, 429, "too_many_attempts")
        assert resp.get_json()["error"]["message"] == MSG_TOO_MANY_ATTEMPTS
        assert resp.headers.getlist("Set-Cookie") == []

    def test_a_success_resets_the_count(self, client, clean_db):
        _fail(client, PRODUCCION_USERNAME, 14)
        assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200
        _fail(client, PRODUCCION_USERNAME, 14)
        assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200

    def test_attempts_older_than_15_minutes_do_not_count(self, client, db_conn):
        old = utc_now() - timedelta(minutes=16)
        for _ in range(15):
            repository.insert_login_attempt(
                db_conn, username=PRODUCCION_USERNAME, ip="203.0.113.9", succeeded=False, attempted_at=old
            )
        db_conn.commit()
        assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200

    def test_other_usernames_are_not_affected(self, client, clean_db):
        _fail(client, PRODUCCION_USERNAME, 15)
        assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200

    def test_unknown_usernames_are_counted_too(self, client, clean_db):
        _fail(client, "nadie", 15)
        _assert_error(api_login(client, "nadie", "wrong-password"), 429, "too_many_attempts")

    def test_every_attempt_is_recorded_with_the_client_ip(self, client, db_conn):
        for password in ("wrong-password", PRODUCCION_PASSWORD):
            api_post(
                client, "/api/auth/login", json={"username": f" {PRODUCCION_USERNAME} ", "password": password},
                headers={"X-Real-IP": "203.0.113.9"},
            )
        with db_conn.cursor() as cur:
            cur.execute("SELECT username, ip, succeeded FROM login_attempts ORDER BY id")
            rows = [(r["username"], r["ip"], r["succeeded"]) for r in cur.fetchall()]
        assert rows == [(PRODUCCION_USERNAME, "203.0.113.9", False), (PRODUCCION_USERNAME, "203.0.113.9", True)]

    def test_refresh_and_logout_record_nothing(self, client, db_conn):
        api_login(client, TEST_USERNAME, TEST_PASSWORD)
        api_post(client, "/api/auth/refresh")
        client.get("/api/auth/me")
        api_post(client, "/api/auth/logout")
        with db_conn.cursor() as cur:
            cur.execute("SELECT count(*) AS n FROM login_attempts")
            row = cur.fetchone()
        assert row is not None and row["n"] == 1
