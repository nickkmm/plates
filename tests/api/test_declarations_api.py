"""Integration tests for the declaration file download API (app/declarations/api.py).

The contract under test:
- GET /api/declarations/<id>/files/<kind>, .../cards/<card_id>/photos/<side>,
  .../pdf and .../photos.zip answer like the Jinja downloads of /declaraciones.
- declarations.review opens everything; production.view alone opens only
  the cédula and card photos of a declaration linked to an order, and gets
  the same 404 not_found as an unknown declaration for everything else.
- No token: 401; neither permission: 403; every answer is Cache-Control: no-store.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

import io
import zipfile

import pytest

from tests.api._helpers import api_login
from tests.api.test_production_api import _assert_error, _custom_role_user
from tests.conftest import (
    PRODUCCION_PASSWORD,
    PRODUCCION_USERNAME,
    PUNTO_VENTA_PASSWORD,
    PUNTO_VENTA_USERNAME,
    TEST_PASSWORD,
    TEST_USERNAME,
)
from tests.web.test_declarations import (
    JPEG,
    PDF,
    PNG,
    _attend,
    _store,
    _unflagged_pending,
    _with_photos,
)

USERS = {
    "admin": (TEST_USERNAME, TEST_PASSWORD),
    "point_of_sale": (PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD),
    "production": (PRODUCCION_USERNAME, PRODUCCION_PASSWORD),
}
CARD_SIDES = (("front", "image/jpeg", JPEG), ("back", "image/jpeg", JPEG), ("used_plates", "image/png", PNG))
ID_PHOTOS = (("id_front", "image/jpeg", JPEG), ("id_back", "image/png", PNG))
FAKE_PDF = b"%PDF-1.4 generated"


@pytest.fixture
def uploads(tmp_path, monkeypatch):
    monkeypatch.setenv("UPLOADS_DIR", str(tmp_path))
    return tmp_path


@pytest.fixture
def fake_pdf(monkeypatch):
    monkeypatch.setattr("app.declarations.api.build_declaration_pdf", lambda **_kw: FAKE_PDF)


def _login(client, user: str):
    assert api_login(client, *USERS[user]).status_code == 200
    return client


def _base(declaration_id: int) -> str:
    return f"/api/declarations/{declaration_id}"


def _full(db_conn, uploads, *, linked: bool = True) -> tuple[int, int, dict[str, str]]:
    """An approved declaration with every file stored (signature, notarized
    PDF, cédula and card photos), linked to an order unless `linked` is False;
    returns (declaration id, card id, stored names)."""
    declaration_id, card_id, names = _with_photos(db_conn, uploads)
    names["signature"] = _store(uploads, PNG, "png")
    names["notarized_pdf"] = _store(uploads, PDF, "pdf")
    with db_conn.cursor() as cur:
        cur.execute(
            "UPDATE declarations SET declarant_signature_path = %s, notarized_pdf_path = %s WHERE id = %s",
            (names["signature"], names["notarized_pdf"], declaration_id),
        )
    if linked:
        _attend(db_conn, declaration_id)
    db_conn.commit()
    return declaration_id, card_id, names


def _assert_file(resp, mimetype: str, body: bytes) -> None:
    assert (resp.status_code, resp.mimetype, resp.data) == (200, mimetype, body)
    assert resp.headers["Cache-Control"] == "no-store"
    assert resp.headers["X-Content-Type-Options"] == "nosniff"


def _all_urls(declaration_id: int, card_id: int) -> list[str]:
    base = _base(declaration_id)
    return [
        *(f"{base}/files/{kind}" for kind in ("signature", "notarized_pdf", "id_front", "id_back")),
        *(f"{base}/cards/{card_id}/photos/{side}" for side, _, _ in CARD_SIDES),
        f"{base}/pdf", f"{base}/photos.zip",
    ]


class TestFiles:
    @pytest.mark.parametrize("user", ["admin", "point_of_sale"])
    @pytest.mark.parametrize("kind,mimetype,body", [
        ("signature", "image/png", PNG), ("notarized_pdf", "application/pdf", PDF), *ID_PHOTOS,
    ])
    def test_reviewers_get_every_file(self, client, db_conn, uploads, user, kind, mimetype, body):
        declaration_id, _, _ = _full(db_conn, uploads, linked=False)
        resp = _login(client, user).get(f"{_base(declaration_id)}/files/{kind}")
        _assert_file(resp, mimetype, body)
        assert "attachment" not in resp.headers.get("Content-Disposition", "")

    @pytest.mark.parametrize("kind,mimetype,body", ID_PHOTOS)
    def test_production_gets_the_cedula_photos_of_a_linked_declaration(
        self, client, db_conn, uploads, kind, mimetype, body,
    ):
        declaration_id, _, _ = _full(db_conn, uploads)
        _assert_file(_login(client, "production").get(f"{_base(declaration_id)}/files/{kind}"), mimetype, body)

    def test_unknown_kind_or_declaration_or_missing_file_is_404(self, client, db_conn, uploads):
        declaration_id, _, names = _full(db_conn, uploads)
        _login(client, "admin")
        _assert_error(client.get(f"{_base(declaration_id)}/files/foo"), 404, "not_found")
        _assert_error(client.get(f"{_base(999999)}/files/signature"), 404, "not_found")
        (uploads / names["signature"]).unlink()
        _assert_error(client.get(f"{_base(declaration_id)}/files/signature"), 404, "not_found")

    def test_no_stored_file_is_404(self, client, db_conn, uploads):
        declaration_id, _, _ = _full(db_conn, uploads)
        with db_conn.cursor() as cur:
            cur.execute("UPDATE declarations SET declarant_id_front_path = NULL WHERE id = %s", (declaration_id,))
        db_conn.commit()
        _assert_error(_login(client, "admin").get(f"{_base(declaration_id)}/files/id_front"), 404, "not_found")


class TestCardPhotos:
    @pytest.mark.parametrize("user", ["admin", "point_of_sale", "production"])
    @pytest.mark.parametrize("side,mimetype,body", CARD_SIDES)
    def test_each_side_of_a_linked_declaration(self, client, db_conn, uploads, user, side, mimetype, body):
        declaration_id, card_id, _ = _full(db_conn, uploads)
        resp = _login(client, user).get(f"{_base(declaration_id)}/cards/{card_id}/photos/{side}")
        _assert_file(resp, mimetype, body)

    def test_unknown_side_or_a_card_of_another_declaration_is_404(self, client, db_conn, uploads):
        declaration_id, card_id, _ = _full(db_conn, uploads)
        other_id, other_card_id, _ = _full(db_conn, uploads)
        _login(client, "admin")
        base = _base(declaration_id)
        _assert_error(client.get(f"{base}/cards/{card_id}/photos/foo"), 404, "not_found")
        _assert_error(client.get(f"{base}/cards/{other_card_id}/photos/front"), 404, "not_found")
        _assert_error(client.get(f"{_base(other_id)}/cards/{card_id}/photos/front"), 404, "not_found")
        _assert_error(client.get(f"{base}/cards/999999/photos/front"), 404, "not_found")
        _assert_error(client.get(f"{_base(999999)}/cards/{card_id}/photos/front"), 404, "not_found")

    def test_a_missing_photo_file_is_404(self, client, db_conn, uploads):
        declaration_id, card_id, names = _full(db_conn, uploads)
        (uploads / names["card_back"]).unlink()
        resp = _login(client, "production").get(f"{_base(declaration_id)}/cards/{card_id}/photos/back")
        _assert_error(resp, 404, "not_found")


class TestPdf:
    @pytest.mark.parametrize("user", ["admin", "point_of_sale"])
    def test_approved_declaration_downloads_an_attachment(self, client, db_conn, uploads, fake_pdf, user):
        declaration_id, _, _ = _full(db_conn, uploads)
        resp = _login(client, user).get(f"{_base(declaration_id)}/pdf")
        _assert_file(resp, "application/pdf", FAKE_PDF)
        assert resp.headers["Content-Disposition"] == f"attachment; filename=declaracion-{declaration_id}.pdf"

    def test_the_real_generator_returns_a_pdf(self, client, db_conn, uploads):
        declaration_id, _, _ = _with_photos(db_conn, uploads)
        db_conn.commit()
        resp = _login(client, "admin").get(f"{_base(declaration_id)}/pdf")
        assert resp.status_code == 200 and resp.data.startswith(b"%PDF-")

    def test_pending_declaration_is_404_pdf_not_available(self, client, db_conn):
        pending_id = _unflagged_pending(db_conn)
        db_conn.commit()
        error = _assert_error(_login(client, "admin").get(f"{_base(pending_id)}/pdf"), 404, "pdf_not_available")
        assert error["message"] == "El PDF solo está disponible para declaraciones aprobadas."

    def test_unknown_declaration_is_404(self, client, clean_db):
        _assert_error(_login(client, "admin").get(f"{_base(999999)}/pdf"), 404, "not_found")


class TestPhotosZip:
    def test_zip_is_an_attachment_with_every_photo(self, client, db_conn, uploads):
        declaration_id, _, _ = _full(db_conn, uploads)
        resp = _login(client, "point_of_sale").get(f"{_base(declaration_id)}/photos.zip")
        assert resp.status_code == 200 and resp.mimetype == "application/zip"
        assert resp.headers["Content-Disposition"] == f"attachment; filename=declaracion-{declaration_id}-fotos.zip"
        assert resp.headers["Cache-Control"] == "no-store"
        assert resp.headers["X-Content-Type-Options"] == "nosniff"
        with zipfile.ZipFile(io.BytesIO(resp.data)) as archive:
            assert sorted(archive.namelist()) == [
                "cedula-atras.png", "cedula-frente.jpg", "tarjeta-1-ABC123-atras.jpg",
                "tarjeta-1-ABC123-frente.jpg", "tarjeta-1-ABC123-placas-usadas.png",
            ]

    def test_zip_equals_the_jinja_zip(self, client, db_conn, uploads):
        declaration_id, _, names = _full(db_conn, uploads)
        (uploads / names["card_back"]).unlink()
        _login(client, "admin")
        api = client.get(f"{_base(declaration_id)}/photos.zip")
        jinja = client.get(f"/declaraciones/{declaration_id}/photos.zip")
        assert api.status_code == jinja.status_code == 200
        with zipfile.ZipFile(io.BytesIO(api.data)) as a, zipfile.ZipFile(io.BytesIO(jinja.data)) as b:
            assert a.namelist() == b.namelist()
            assert len(a.namelist()) == 4
            assert all(a.read(name) == b.read(name) for name in a.namelist())

    def test_no_photo_left_or_unknown_declaration_is_404(self, client, db_conn, uploads):
        declaration_id, _, names = _full(db_conn, uploads)
        for name in ("id_front", "id_back", "card_front", "card_back", "used_plates"):
            (uploads / names[name]).unlink()
        _login(client, "admin")
        _assert_error(client.get(f"{_base(declaration_id)}/photos.zip"), 404, "not_found")
        _assert_error(client.get(f"{_base(999999)}/photos.zip"), 404, "not_found")


class TestAccess:
    def test_production_gets_404_for_everything_of_an_unlinked_declaration(self, client, db_conn, uploads):
        declaration_id, card_id, _ = _full(db_conn, uploads, linked=False)
        _login(client, "production")
        for url in _all_urls(declaration_id, card_id):
            _assert_error(client.get(url), 404, "not_found")

    def test_production_gets_404_for_the_private_files_of_a_linked_declaration(
        self, client, db_conn, uploads, fake_pdf,
    ):
        declaration_id, _, _ = _full(db_conn, uploads)
        base = _base(declaration_id)
        _login(client, "production")
        for url in (f"{base}/files/signature", f"{base}/files/notarized_pdf", f"{base}/pdf", f"{base}/photos.zip"):
            _assert_error(client.get(url), 404, "not_found")

    def test_production_gets_not_found_for_a_pending_pdf(self, client, db_conn):
        pending_id = _unflagged_pending(db_conn)
        db_conn.commit()
        _assert_error(_login(client, "production").get(f"{_base(pending_id)}/pdf"), 404, "not_found")

    def test_no_token_is_401(self, client, db_conn, uploads):
        declaration_id, card_id, _ = _full(db_conn, uploads)
        for url in _all_urls(declaration_id, card_id):
            _assert_error(client.get(url), 401, "not_authenticated")

    def test_neither_permission_is_403(self, client, db_conn, uploads):
        declaration_id, card_id, _ = _full(db_conn, uploads)
        _custom_role_user(db_conn, ("inventory.manage",))
        _login(client, "point_of_sale")
        for url in _all_urls(declaration_id, card_id):
            _assert_error(client.get(url), 403, "forbidden")

    def test_a_role_with_only_production_view_follows_the_production_rule(self, client, db_conn, uploads):
        declaration_id, card_id, _ = _full(db_conn, uploads)
        _custom_role_user(db_conn, ("production.view",))
        _login(client, "point_of_sale")
        base = _base(declaration_id)
        _assert_file(client.get(f"{base}/files/id_front"), "image/jpeg", JPEG)
        _assert_file(client.get(f"{base}/cards/{card_id}/photos/front"), "image/jpeg", JPEG)
        _assert_error(client.get(f"{base}/files/signature"), 404, "not_found")

