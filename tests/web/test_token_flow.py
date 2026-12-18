"""The Jinja pages on the JWT cookie login, end to end through app.web.app.

The contract under test:
- A genuine but expired access token sends a page through
  /api/auth/refresh/continue, which rotates the tokens and comes back.
- refresh/continue never redirects off-site, with or without a refresh cookie.
- Every route behind @permission_required refuses a request without a token
  (302 to /login, or 401 under /api) and one without its code (403).
- Flask no longer serves /login (the Next.js screen behind the proxy does);
  POST /logout ends at /api/auth/logout/continue, which revokes the refresh
  token.

Needs a real Postgres connection for the login tests (`test_credentials`).
"""

from __future__ import annotations

import hashlib
import re
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import pytest

from app.auth import repository
from app.auth.permissions import PERMISSION_CODES
from app.shared import db
from app.shared.timezones import utc_now
from app.web.app import app as flask_app
from tests.conftest import TEST_USERNAME
from tests.web._helpers import expire_access_token, log_in, log_in_without_permissions, set_access_token

_TOKEN_RE = re.compile(r'name="csrf_token" value="([^"]+)"')
EVIL_NEXTS = ("https://evil.example", "//evil.example", "/\\evil.example", "http:evil.example")


def _set_cookies(resp) -> dict[str, str]:
    return {header.split("=", 1)[0]: header for header in resp.headers.getlist("Set-Cookie")}


def _cookie_value(header: str) -> str:
    return header.split(";", 1)[0].split("=", 1)[1]


def _assert_local(location: str) -> None:
    parsed = urlparse(location)
    assert parsed.netloc in ("", "localhost"), location
    assert parsed.path.startswith("/") and not parsed.path.startswith("//"), location
    assert "\\" not in parsed.path, location


class TestExpiredTokenRefreshes:
    def test_a_page_goes_through_refresh_and_comes_back(self, client, test_credentials):
        log_in(client, *test_credentials)
        expire_access_token(client)

        resp = client.get("/?x=1")
        assert resp.status_code == 302
        location = urlparse(resp.headers["Location"])
        assert location.path == "/api/auth/refresh/continue"
        assert parse_qs(location.query) == {"next": ["/?x=1"]}

        resp = client.get(resp.headers["Location"])
        assert resp.status_code == 302
        location = urlparse(resp.headers["Location"])
        assert (location.path, location.query) == ("/", "x=1")
        cookies = _set_cookies(resp)
        assert _cookie_value(cookies["access_token"])
        assert _cookie_value(cookies["refresh_token"])

        # Signed in again: / sends the admin to the point of sale.
        assert urlparse(client.get(resp.headers["Location"]).headers["Location"]).path == "/orders/new"

    def test_me_with_an_expired_token_is_still_a_json_401(self, client, test_credentials):
        log_in(client, *test_credentials)
        expire_access_token(client)
        resp = client.get("/api/auth/me")
        assert resp.status_code == 401
        assert resp.content_type == "application/json"
        assert resp.get_json()["error"]["code"] == "not_authenticated"

    def test_refresh_continue_is_never_cached(self, client, test_credentials):
        assert client.get("/api/auth/refresh/continue?next=/records").headers["Cache-Control"] == "no-store"
        log_in(client, *test_credentials)
        assert client.get("/api/auth/refresh/continue?next=/records").headers["Cache-Control"] == "no-store"


class TestRefreshContinueStaysOnSite:
    @pytest.mark.parametrize("next_url", EVIL_NEXTS)
    def test_with_a_refresh_cookie(self, client, test_credentials, next_url):
        log_in(client, *test_credentials)
        resp = client.get("/api/auth/refresh/continue", query_string={"next": next_url})
        assert resp.status_code == 302
        _assert_local(resp.headers["Location"])
        assert urlparse(resp.headers["Location"]).path == "/"
        assert _cookie_value(_set_cookies(resp)["access_token"])

    @pytest.mark.parametrize("next_url", EVIL_NEXTS)
    def test_without_a_refresh_cookie(self, client, next_url):
        resp = client.get("/api/auth/refresh/continue", query_string={"next": next_url})
        assert resp.status_code == 302
        location = urlparse(resp.headers["Location"])
        _assert_local(resp.headers["Location"])
        assert location.path == "/login"
        assert "evil" not in location.query
        cookies = _set_cookies(resp)
        assert _cookie_value(cookies["access_token"]) == ""
        assert _cookie_value(cookies["refresh_token"]) == ""

    def test_without_a_refresh_cookie_keeps_a_safe_next(self, client):
        resp = client.get("/api/auth/refresh/continue", query_string={"next": "/records?x=1"})
        location = urlparse(resp.headers["Location"])
        assert location.path == "/login"
        assert parse_qs(location.query) == {"next": ["/records?x=1"]}


def _guarded_rules():
    """(url, method, required codes) for every rule whose view has required_permissions."""
    for rule in flask_app.url_map.iter_rules():
        codes = getattr(flask_app.view_functions[rule.endpoint], "required_permissions", None)
        if codes is None:
            continue
        url = re.sub(r"<[^>]+>", "1", rule.rule)
        for method in sorted((rule.methods or set()) - {"HEAD", "OPTIONS"}):
            yield url, method, codes


class TestEveryGuardedRoute:
    def test_refuses_without_a_token_and_without_its_code(self, client):
        visited = 0
        for url, method, codes in _guarded_rules():
            # An /api write without X-Requested-With is refused before the guard runs.
            headers = {"X-Requested-With": "XMLHttpRequest"} if url.startswith("/api/") else {}
            client.delete_cookie("access_token", path="/")
            resp = client.open(url, method=method, headers=headers)
            if url.startswith("/api/"):
                assert resp.status_code == 401, (method, url)
            else:
                assert resp.status_code == 302, (method, url)
                assert urlparse(resp.headers["Location"]).path == "/login", (method, url)

            set_access_token(client, 1, "someone", PERMISSION_CODES - set(codes))
            assert client.open(url, method=method, headers=headers).status_code == 403, (method, url)
            visited += 1
        assert visited >= 45


class TestNoFlaskLogin:
    """/login is the Next.js screen behind the proxy: Flask answers 404 to
    GET and 404 or 405 to POST, and sets no cookie."""

    def test_get_login_is_404(self, client):
        assert client.get("/login").status_code == 404
        assert client.get("/login?next=/records").status_code == 404

    def test_post_login_is_refused_and_sets_no_cookie(self, client, test_credentials):
        username, password = test_credentials
        resp = client.post("/login", data={"username": username, "password": password})
        assert resp.status_code in (404, 405)
        assert "access_token" not in _set_cookies(resp)
        assert client.get_cookie("access_token") is None

    def test_api_login_session_writes_no_session_user(self, client, test_credentials, db_conn):
        assert log_in(client, *test_credentials).status_code == 200
        with client.session_transaction() as sess:
            assert "user" not in sess
            assert "user_id" not in sess

        user = repository.get_user_by_username(db_conn, TEST_USERNAME)
        assert user is not None
        me = client.get("/api/auth/me")
        assert me.status_code == 200
        assert me.get_json()["user"] == {"id": user.id, "username": TEST_USERNAME}


class TestJinjaLogout:
    def test_logout_revokes_the_refresh_token_and_clears_both_cookies(self, client, clean_db, db_conn):
        previous = flask_app.config["WTF_CSRF_ENABLED"]
        flask_app.config["WTF_CSRF_ENABLED"] = True
        try:
            # The 403 page of a user without permissions is the one Flask page with _nav.html.
            log_in_without_permissions(client, db_conn)
            refresh = client.get_cookie("refresh_token", path="/api/auth")
            assert refresh is not None

            match = _TOKEN_RE.search(client.get("/").get_data(as_text=True))
            assert match is not None
            resp = client.post("/logout", data={"csrf_token": match.group(1)}, follow_redirects=True)
        finally:
            flask_app.config["WTF_CSRF_ENABLED"] = previous

        assert resp.request.path == "/login"
        assert [r.request.path for r in resp.history] == ["/logout", "/api/auth/logout/continue"]
        assert client.get_cookie("access_token") is None
        assert client.get_cookie("refresh_token", path="/api/auth") is None
        with db_conn.cursor() as cur:
            cur.execute(
                "SELECT revoked_at FROM refresh_tokens WHERE token_hash = %s",
                (hashlib.sha256(refresh.value.encode()).hexdigest(),),
            )
            row = cur.fetchone()
        assert row is not None and row["revoked_at"] is not None

        resp = client.get("/")
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/login"

    def test_logout_continue_without_a_refresh_cookie_just_clears(self, client):
        resp = client.get("/api/auth/logout/continue")
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/login"
        assert resp.headers["Cache-Control"] == "no-store"


class TestNoDatabaseOnGuardedPages:
    def test_a_guarded_view_answers_with_the_database_down(self, client, monkeypatch):
        """The access check reads only the cookie, and / picks the landing from
        the token alone, so the request succeeds with get_conn patched to
        raise."""

        def no_db(*_args, **_kwargs):
            raise AssertionError("no database read expected")

        monkeypatch.setattr(db, "get_conn", no_db)
        set_access_token(client, 1, "someone", ["records.view"], now=utc_now() - timedelta(seconds=10))
        resp = client.get("/")
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/orders"
