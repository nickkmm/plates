"""Integration tests for the sign-in lifecycle as the API sees it (sign-in
through POST /api/auth/login, the API the Next.js login page at /login
calls) plus /healthz, the one route of app/main.py outside /api. Flask
itself serves no /login.

The tests that assert a real 200 from a protected endpoint (e.g. GET
/api/orders) or that need `authenticate()` to actually query `users`
(Fase 2's DB-backed login) request `clean_db` explicitly."""

from __future__ import annotations

import logging

from tests.api._helpers import log_in, permissions


class TestLoginRequired:
    def test_an_anonymous_request_is_a_json_401(self, client):
        resp = client.get("/api/auth/me")
        assert resp.status_code == 401
        assert resp.get_json()["error"]["code"] == "not_authenticated"


class TestLogin:
    def test_valid_credentials_authenticate_with_every_permission(self, client, test_credentials):
        """Signing in touches the DB (it queries `users`), via the
        `test_credentials` fixture's own `clean_db` dependency. /api/auth/me
        itself never queries the DB, so this proves the token was accepted."""
        username, password = test_credentials
        assert log_in(client, username, password).status_code == 200
        assert "orders.capture" in permissions(client)

    def test_valid_credentials_grant_access_to_a_protected_page(self, client, test_credentials, clean_db):
        username, password = test_credentials
        log_in(client, username, password)
        resp = client.get("/api/orders")
        assert resp.status_code == 200

    def test_wrong_password_does_not_authenticate(self, client, test_credentials):
        username, _ = test_credentials
        resp = log_in(client, username, "wrong-password")
        assert resp.status_code == 401
        assert client.get("/api/auth/me").status_code == 401

    def test_successful_login_is_logged(self, client, test_credentials, caplog):
        """A successful login must produce an INFO-level activity log line
        (see app.main's app.logger.setLevel(logging.INFO) -- without it
        this is silently dropped by Flask's default WARNING-level handler),
        the only way to see "who logged in when" outside the DB."""
        username, password = test_credentials
        with caplog.at_level(logging.INFO):
            log_in(client, username, password)
        assert any(r.message == f"login: user={username} roles=admin" for r in caplog.records)

    def test_failed_login_is_not_logged_as_a_login(self, client, clean_db, caplog):
        with caplog.at_level(logging.INFO):
            log_in(client, "ghost", "whatever")
        assert not any(r.message.startswith("login:") for r in caplog.records)

    def test_unknown_username_does_not_authenticate(self, client, clean_db):
        resp = log_in(client, "ghost", "whatever")
        assert resp.status_code == 401

    def test_production_role_gets_the_production_board_and_the_orders_list(self, client, produccion_credentials):
        """production's screens are the Producción board (production.view)
        and the orders list (records.view); never the point of sale or the
        admin screens."""
        username, password = produccion_credentials
        log_in(client, username, password)
        perms = permissions(client)
        assert {"production.view", "records.view"} <= perms
        assert not perms & {"orders.capture", "inventory.manage", "pricing.manage", "customers.manage",
                            "duplicates.review", "users.manage"}

    def test_admin_may_open_the_users_screen(self, authenticated_client):
        assert "users.manage" in permissions(authenticated_client)


class TestHealthz:
    def test_returns_200_without_a_token(self, client):
        resp = client.get("/healthz")
        assert resp.status_code == 200
        assert resp.get_json() == {"status": "ok"}


class TestFlaskNoLongerServesLogin:
    """/login is the Next.js screen behind the proxy (deploy/nginx/routes/
    login.conf); Flask alone answers 404 to GET and refuses a POST."""

    def test_get_login_is_404(self, client):
        assert client.get("/login").status_code == 404

    def test_get_login_while_logged_in_is_404_too(self, authenticated_client):
        assert authenticated_client.get("/login").status_code == 404

    def test_post_login_is_refused(self, client):
        assert client.post("/login", data={"username": "u", "password": "p"}).status_code in (404, 405)
