"""CSRF protection (Flask-WTF CSRFProtect, app/web/csrf.py), tested ON.

Every other test module runs with CSRF off (the `client` fixture in
tests/web/conftest.py); the `csrf_on` fixture here turns it back on and
restores the earlier value on teardown. Tokens are read from a rendered page,
like a browser would.

The contract under test:
- A POST without a valid token answers the Spanish 400 page and the route
  never runs: no row changes and no token cookie is set or cleared.
- The same POST with the token from a rendered page behaves as it does today.
- An upload accepts the token in the X-CSRFToken header too.
- /logout is POST-only.
- Signing in goes through /api/auth/login, which is exempt from the token.
- Every posting form in app/web/templates/ carries the token.
"""

from __future__ import annotations

import hashlib
import io
import re
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

import pytest
from psycopg.rows import tuple_row

from app.orders import repository as orders_repository
from app.shared import db
from app.web.app import app as flask_app
from tests.conftest import TEST_PASSWORD, TEST_USERNAME
from tests.pdf_fixtures import build_pedido_pdf
from tests.web._helpers import _insert_order, log_in, make_row

CSRF_MESSAGE = "La sesión expiró, recarga la página e intenta de nuevo."
TEMPLATES_DIR = Path(__file__).resolve().parents[2] / "app" / "web" / "templates"
_TOKEN_RE = re.compile(r'name="csrf_token" value="([^"]+)"')


@pytest.fixture
def csrf_on(client):
    previous = flask_app.config["WTF_CSRF_ENABLED"]
    flask_app.config["WTF_CSRF_ENABLED"] = True
    try:
        yield client
    finally:
        flask_app.config["WTF_CSRF_ENABLED"] = previous


def _token(client, path: str) -> str:
    html = client.get(path).get_data(as_text=True)
    match = _TOKEN_RE.search(html)
    assert match is not None, f"no csrf_token on {path}"
    return match.group(1)


def _log_in(client) -> None:
    assert log_in(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200


@pytest.fixture
def staff(csrf_on, test_credentials):
    """The CSRF-on client, logged in as the admin test user (with a token)."""
    _log_in(csrf_on)
    return csrf_on


def _assert_csrf_rejected(resp) -> None:
    assert resp.status_code == 400
    html = resp.get_data(as_text=True)
    assert CSRF_MESSAGE in html
    assert "Salir" not in html
    assert resp.headers["Cache-Control"] == "no-store"


def _logged_in(client) -> bool:
    return urlparse(client.get("/").headers["Location"]).path != "/login"


class TestLogin:
    def test_api_login_needs_no_token(self, csrf_on, test_credentials):
        assert log_in(csrf_on, TEST_USERNAME, TEST_PASSWORD).status_code == 200
        assert csrf_on.get_cookie("access_token") is not None
        assert csrf_on.get_cookie("refresh_token", path="/api/auth") is not None
        assert _logged_in(csrf_on)


class TestLogout:
    def test_get_is_405_and_keeps_the_session(self, staff):
        assert staff.get("/logout").status_code == 405
        assert _logged_in(staff)

    def test_post_without_token_is_rejected_and_keeps_the_session(self, staff):
        _assert_csrf_rejected(staff.post("/logout"))
        assert _logged_in(staff)

    def test_post_with_token_logs_out(self, staff, db_conn):
        refresh = staff.get_cookie("refresh_token", path="/api/auth")
        assert refresh is not None
        resp = staff.post("/logout", data={"csrf_token": _token(staff, "/records/search-pdf")})
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/api/auth/logout/continue"
        resp = staff.get(resp.headers["Location"])
        assert urlparse(resp.headers["Location"]).path == "/login"
        assert staff.get_cookie("access_token") is None
        assert staff.get_cookie("refresh_token", path="/api/auth") is None
        with db_conn.cursor() as cur:
            cur.execute("SELECT revoked_at FROM refresh_tokens WHERE token_hash = %s", (hashlib.sha256(refresh.value.encode()).hexdigest(),))
            row = cur.fetchone()
        assert row is not None and row["revoked_at"] is not None
        assert not _logged_in(staff)


def _order_numbers() -> list[str]:
    with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
        cur.execute("SELECT order_number FROM production_orders")
        return [row[0] for row in cur.fetchall()]


class TestRecordSave:
    _DATA = {
        "payment_method": "OTROS",
        "order_number": "3001", "order_date": "2026-01-01",
        "requested_by": "PEDRO",
        "plate_id": [""], "plate_type": ["CARRO PARTICULAR"],
        "plate_number": ["AAA111"], "plate_to": [""], "quantity": ["1"],
        "city": ["BOGOTA"], "is_plate_annulled": ["off"],
    }

    def test_save(self, staff, db_conn):
        order_id = _insert_order(db_conn, order_number="3000", order_date=date(2026, 1, 1), requested_by="PEDRO")
        db_conn.commit()
        url = f"/records/{order_id}/save"
        _assert_csrf_rejected(staff.post(url, data=self._DATA))
        assert _order_numbers() == ["3000"]

        token = _token(staff, f"/records/{order_id}/edit")
        assert staff.post(url, data={**self._DATA, "csrf_token": token}).status_code == 302
        assert _order_numbers() == ["3001"]


class TestUpload:
    def _upload(self, client, **kwargs):
        return client.post(
            "/records/search-pdf",
            data={"file": (io.BytesIO(build_pedido_pdf()), "pedido.pdf"), **kwargs.pop("data", {})},
            content_type="multipart/form-data",
            **kwargs,
        )

    def test_pdf_without_token_is_rejected(self, staff):
        _assert_csrf_rejected(self._upload(staff))

    def test_pdf_with_the_token_only_in_the_header_is_accepted(self, staff):
        token = _token(staff, "/records/search-pdf")
        resp = self._upload(staff, headers={"X-CSRFToken": token})
        assert resp.status_code == 200
        assert CSRF_MESSAGE not in resp.get_data(as_text=True)

    def test_pdf_with_the_form_field_is_accepted(self, staff):
        token = _token(staff, "/records/search-pdf")
        assert self._upload(staff, data={"csrf_token": token}).status_code == 200


class TestRecords:
    def test_delete(self, staff, db_conn):
        order_id = _insert_order(db_conn, order_number="2800", order_date=date(2026, 1, 1), requested_by="PEDRO")
        db_conn.commit()

        _assert_csrf_rejected(staff.post("/records/delete", data={"order_id": str(order_id)}))
        assert _order_numbers() == ["2800"]

        token = _token(staff, "/records/search-pdf")
        resp = staff.post("/records/delete", data={"order_id": str(order_id), "csrf_token": token})
        assert resp.status_code == 302
        assert _order_numbers() == []


class TestRecordSave:
    def test_save(self, staff, db_conn):
        order_id = _insert_order(db_conn, order_number="2300", order_date=date(2026, 1, 1), requested_by="PEDRO")
        db_conn.commit()
        data = {"order_number": "2301", "order_date": "2026-01-01", "requested_by": "PEDRO"}

        _assert_csrf_rejected(staff.post(f"/records/{order_id}/save", data=data))
        assert _order_numbers() == ["2300"]

        token = _token(staff, f"/records/{order_id}/edit")
        resp = staff.post(f"/records/{order_id}/save", data={**data, "csrf_token": token})
        assert resp.status_code == 302
        assert _order_numbers() == ["2301"]


def test_every_posting_form_carries_the_token():
    templates = sorted(TEMPLATES_DIR.glob("*.html"))
    assert templates
    checked = posting = 0
    for path in templates:
        html = path.read_text(encoding="utf-8")
        posting += html.lower().count('method="post"')
        for match in re.finditer(r"<form\b[^>]*>", html):
            if 'method="post"' not in match.group(0).lower():
                continue
            body = html[match.end():html.index("</form>", match.end())]
            assert "csrf_token()" in body, f"{path.name}: a posting form without csrf_token()"
            checked += 1
    # every method="post" belongs to a <form> tag the loop above checked
    assert checked == posting > 0
