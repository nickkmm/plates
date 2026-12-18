"""Integration tests for the sign-in/logout session lifecycle as the Flask
pages see it (sign-in through POST /api/auth/login, the API the Next.js
login page at /login calls; POST /logout) plus the two bare routes that live
directly in app/web/app.py rather than in a blueprint: / and /healthz.
Flask itself no longer serves /login (app/auth/routes.py keeps /logout only).

Tests that only need to inspect a redirect's Location header (not the
fully-rendered target page) deliberately avoid the `clean_db` fixture so
they run with zero DB dependency; the ones that assert a real 200 from a
protected page (e.g. /records/search-pdf) or that need `authenticate()` to actually query `users` (Fase
2's DB-backed login) request `clean_db` explicitly."""

from __future__ import annotations

import logging
from urllib.parse import parse_qs, urlparse

from tests.web._helpers import log_in


class TestLoginRequired:
    def test_redirects_to_login_with_next(self, client):
        resp = client.get("/records/42/edit")
        assert resp.status_code == 302
        location = urlparse(resp.headers["Location"])
        assert location.path == "/login"
        assert parse_qs(location.query).get("next") == ["/records/42/edit"]

    def test_different_protected_route_also_redirects(self, client):
        resp = client.get("/records/search-pdf")
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/login"

    def test_no_session_root_redirects_to_login(self, client):
        resp = client.get("/")
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/login"

    def test_next_preserves_query_string(self, client):
        """request.full_path always has a trailing '?' when there's no query
        string (stripped by login_required); with a real query string it
        doesn't end in '?', so nothing should be trimmed off it."""
        resp = client.get("/records/5/edit?x=1")
        location = urlparse(resp.headers["Location"])
        assert location.path == "/login"
        assert parse_qs(location.query).get("next") == ["/records/5/edit?x=1"]



class TestLogin:
    def test_valid_credentials_authenticate_and_reach_the_point_of_sale(self, client, test_credentials):
        """Signing in touches the DB (it queries `users`), via the
        `test_credentials` fixture's own `clean_db` dependency. `/` itself
        never queries the DB (it just redirects to /orders/new), so this proves
        the token was accepted using only the Location header."""
        username, password = test_credentials
        assert log_in(client, username, password).status_code == 200

        resp2 = client.get("/")
        assert urlparse(resp2.headers["Location"]).path == "/orders/new"

    def test_valid_credentials_grant_access_to_a_protected_page(self, client, test_credentials, clean_db):
        username, password = test_credentials
        log_in(client, username, password)
        resp = client.get("/records/search-pdf")
        assert resp.status_code == 200

    def test_wrong_password_does_not_authenticate(self, client, test_credentials):
        username, _ = test_credentials
        resp = log_in(client, username, "wrong-password")
        assert resp.status_code == 401

        resp2 = client.get("/")
        assert urlparse(resp2.headers["Location"]).path == "/login"

    def test_successful_login_is_logged(self, client, test_credentials, caplog):
        """A successful login must produce an INFO-level activity log line
        (see app.web.app's app.logger.setLevel(logging.INFO) -- without it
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

    def test_login_stores_user_and_user_id_but_no_role_in_session(self, client, test_credentials):
        """The user and their permissions travel in the access token cookie;
        the session stores no user, user_id or role."""
        username, password = test_credentials
        log_in(client, username, password)
        assert client.get_cookie("access_token") is not None
        with client.session_transaction() as sess:
            assert "user" not in sess
            assert "user_id" not in sess
            assert "role" not in sess

    def test_login_of_another_role_also_stores_no_role(self, client, produccion_credentials):
        username, password = produccion_credentials
        log_in(client, username, password)
        assert client.get_cookie("access_token") is not None
        with client.session_transaction() as sess:
            assert "user" not in sess
            assert "role" not in sess

    def test_root_redirects_production_role_to_the_production_board(self, client, produccion_credentials):
        """Regression guard: '/' used to always redirect to the point of sale
        regardless of role -- for 'production' that route 403s, so the person landed
        straight on an error page right after logging in. The login page
        sends a user without ?next= to '/', so the landing must be role-aware:
        production's first nav entry is the Producción board (the Next.js
        /production screen)."""
        username, password = produccion_credentials
        log_in(client, username, password)
        resp = client.get("/")
        assert urlparse(resp.headers["Location"]).path == "/production"

    def test_production_role_nav_shows_only_production_and_records(self, client, produccion_credentials):
        username, password = produccion_credentials
        log_in(client, username, password)
        html = client.get("/records/search-pdf").data.decode()
        assert '<a href="/production" class="">Producción</a>' in html and '<a href="/orders" class="on">Pedidos</a>' in html
        for path in ("/orders/new", "/cash-summary", "/declarations", "/orders/duplicates", "/inventory", "/prices",
                     "/customers", "/users"):
            assert f'href="{path}' not in html

    def test_admin_nav_links_usuarios_to_the_next_users_screen(self, authenticated_client):
        html = authenticated_client.get("/records/search-pdf").get_data(as_text=True)
        assert 'href="/users"' in html and ">Usuarios</a>" in html
        assert html.index('href="/customers"') < html.index('href="/users"')



class TestStaleSessionPredatingRoles:
    """Regression guard for a real production incident (2026-08-22): a session
    cookie created before roles existed has 'user' but no 'role' key. Both
    decorators used to treat that as "logged in, role is None, None isn't a
    full-access role" -> a dead-end 403 with no way to recover short of
    manually clearing cookies. It must instead be treated like "not logged
    in" -- bounce to /login so a fresh login fixes it themselves. Such a
    cookie also has no 'user_id', which is what marks it stale today."""

    def test_an_order_page_redirects_to_login_instead_of_403(self, client):
        with client.session_transaction() as sess:
            sess["user"] = "someone"  # no "role" key -- simulates a pre-roles cookie
        resp = client.get("/records/42/edit")
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/login"

    def test_consulta_allowed_route_also_redirects_to_login(self, client):
        with client.session_transaction() as sess:
            sess["user"] = "someone"
        resp = client.get("/records/search-pdf")
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/login"

    def test_the_stale_session_is_cleared(self, client):
        with client.session_transaction() as sess:
            sess["user"] = "someone"
        client.get("/records/search-pdf")
        with client.session_transaction() as sess:
            assert "user" not in sess

    def test_a_fresh_login_recovers_full_access(self, client, test_credentials):
        """The whole point: logging out/in again (not clearing cookies by
        hand) is enough to fix it, since a real login always sets 'user_id'."""
        with client.session_transaction() as sess:
            sess["user"] = "someone"
        client.get("/records/search-pdf")  # bounced, session cleared

        username, password = test_credentials
        log_in(client, username, password)
        resp = client.get("/records/search-pdf")
        assert resp.status_code == 200



class TestLogout:
    def test_logout_clears_session(self, client, test_credentials):
        username, password = test_credentials
        log_in(client, username, password)
        resp = client.get("/")
        assert urlparse(resp.headers["Location"]).path == "/orders/new"  # logged in

        client.post("/logout")
        resp2 = client.get("/")
        assert urlparse(resp2.headers["Location"]).path == "/login"  # logged out



class TestHealthz:
    def test_returns_200_without_session(self, client):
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
