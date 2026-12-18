"""The JWT cookie login, end to end through app.main.

The contract under test:
- /api/auth/refresh/continue (kept until the cookie-path task of
  docs/MIGRATION_PLAN.md) rotates the tokens and comes back on-site, with or
  without a refresh cookie.
- Every route behind @permission_required refuses a request without a token
  (401) and one without its code (403).
- Flask serves no /login (the Next.js screen behind the proxy does).

Needs a real Postgres connection for the login tests (`test_credentials`).
"""

from __future__ import annotations

import re
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import pytest

from app.auth import repository
from app.auth.permissions import PERMISSION_CODES
from app.main import app as flask_app
from app.shared import db
from app.shared.timezones import utc_now
from tests.api._helpers import expire_access_token, log_in, set_access_token
from tests.conftest import TEST_USERNAME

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
    def test_refresh_continue_rotates_the_tokens_and_comes_back(self, client, test_credentials):
        log_in(client, *test_credentials)
        expire_access_token(client)
        assert client.get("/api/auth/me").status_code == 401

        resp = client.get("/api/auth/refresh/continue", query_string={"next": "/?x=1"})
        assert resp.status_code == 302
        location = urlparse(resp.headers["Location"])
        assert (location.path, location.query) == ("/", "x=1")
        cookies = _set_cookies(resp)
        assert _cookie_value(cookies["access_token"])
        assert _cookie_value(cookies["refresh_token"])

        # Signed in again.
        assert client.get("/api/auth/me").status_code == 200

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
            headers = {"X-Requested-With": "XMLHttpRequest"}
            client.delete_cookie("access_token", path="/")
            assert client.open(url, method=method, headers=headers).status_code == 401, (method, url)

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

    def test_api_login_signs_the_user_in(self, client, test_credentials, db_conn):
        assert log_in(client, *test_credentials).status_code == 200

        user = repository.get_user_by_username(db_conn, TEST_USERNAME)
        assert user is not None
        me = client.get("/api/auth/me")
        assert me.status_code == 200
        assert me.get_json()["user"] == {"id": user.id, "username": TEST_USERNAME}


class TestNoDatabaseOnGuardedPages:
    def test_a_guarded_view_answers_with_the_database_down(self, client, monkeypatch):
        """The access check reads only the cookie, and /api/auth/me answers
        from the token alone, so the request succeeds with get_conn patched to
        raise."""

        def no_db(*_args, **_kwargs):
            raise AssertionError("no database read expected")

        monkeypatch.setattr(db, "get_conn", no_db)
        set_access_token(client, 1, "someone", ["records.view"], now=utc_now() - timedelta(seconds=10))
        resp = client.get("/api/auth/me")
        assert resp.status_code == 200
        assert resp.get_json()["permissions"] == ["records.view"]
