from __future__ import annotations

import io
from pathlib import Path

import psycopg
import pytest

from app.orders.pdf_extract import ParsedLine
from app.portal import repository
from tests.api._helpers import XHR, api_login, log_in_without_permissions
from tests.api.test_portal_pedidos_api import (  # noqa: F401
    LINES,
    _added,
    _assert_error,
    _delete,
    _login,
    _open,
    _patch,
    _People,
    _submit,
    people,
)
from tests.api.test_portal_sent_pedidos_api import SENT, _return, _sent_a
from tests.conftest import PRODUCCION_PASSWORD, PRODUCCION_USERNAME, TEST_PASSWORD, TEST_USERNAME

JPEG = b"\xff\xd8\xff\xe0 front"
PNG = b"\x89PNG\r\n\x1a\n back"
STAFF = "/api/customer-pedidos"
MB = 1024 * 1024
NO_PHOTOS = {"front": None, "back": None}


@pytest.fixture(autouse=True)
def uploads(tmp_path, monkeypatch) -> Path:
    root = tmp_path / "uploads"
    root.mkdir()
    monkeypatch.setenv("UPLOADS_DIR", str(root))
    return root


def _files(uploads: Path) -> list[bytes]:
    return sorted(path.read_bytes() for path in uploads.iterdir())


def _photo_url(line_id: int, side: str = "front", pedido_id: int | None = None) -> str:
    base = LINES if pedido_id is None else f"{SENT}/{pedido_id}/lines"
    return f"{base}/{line_id}/photos/{side}"


def _put(client, url: str, content: bytes = JPEG, headers=XHR):
    return client.put(
        url, data={"file": (io.BytesIO(content), "foto.jpg")}, content_type="multipart/form-data", headers=headers,
    )


def _saved(client, url: str, content: bytes = JPEG) -> dict:
    resp = _put(client, url, content)
    assert resp.status_code == 200, resp.get_json()
    return resp.get_json()


def _line_id(db_conn, pedido_id: int) -> int:
    with db_conn.cursor() as cur:
        cur.execute("SELECT id FROM customer_pedido_lines WHERE customer_pedido_id = %s", (pedido_id,))
        return int(cur.fetchone()["id"])


def _store_photo(db_conn, uploads: Path, line_id: int, people: _People, side: str = "front") -> None:
    name = f"{line_id:032x}.jpg"
    (uploads / name).write_bytes(JPEG)
    repository.insert_line_photo(db_conn, line_id, side, file_name=name, uploaded_by=people.ana)
    db_conn.commit()


class TestOpenPedido:
    def test_add_view_and_remove_both_sides(self, client, people, uploads):
        _login(client, "ana")
        line = _added(client)
        assert line["photos"] == NO_PHOTOS

        front = _saved(client, _photo_url(line["id"]))
        assert front["photos"]["front"].startswith(_photo_url(line["id"]) + "?v=")
        assert front["photos"]["back"] is None
        both = _saved(client, _photo_url(line["id"], "back"), PNG)
        assert _open(client)["lines"] == [both]

        shown = client.get(both["photos"]["back"])
        assert (shown.status_code, shown.data, shown.mimetype) == (200, PNG, "image/png")
        assert shown.headers["Cache-Control"] == "no-store"
        assert shown.headers["X-Content-Type-Options"] == "nosniff"

        assert client.delete(_photo_url(line["id"]), headers=XHR).status_code == 204
        assert _open(client)["lines"][0]["photos"] == {"front": None, "back": both["photos"]["back"]}
        assert _files(uploads) == [PNG]
        _assert_error(client.get(_photo_url(line["id"])), 404, "not_found")
        _assert_error(client.delete(_photo_url(line["id"]), headers=XHR), 404, "not_found")

    def test_replacing_changes_the_url_and_deletes_the_old_file(self, client, people, uploads):
        _login(client, "ana")
        url = _photo_url(_added(client)["id"])
        first = _saved(client, url)["photos"]["front"]
        second = _saved(client, url, PNG)["photos"]["front"]
        assert first != second
        assert client.get(second).data == PNG
        assert _files(uploads) == [PNG]

    def test_the_photos_stay_when_the_plate_changes(self, client, people, uploads):
        _login(client, "ana")
        line = _added(client)
        photos = _saved(client, _photo_url(line["id"]))["photos"]
        resp = _patch(client, line["id"], plate_number="XYZ789")
        assert resp.status_code == 200
        assert (resp.get_json()["plate_number"], resp.get_json()["photos"]) == ("XYZ789", photos)
        assert _files(uploads) == [JPEG]

    def test_turning_the_line_into_a_range_deletes_them(self, client, people, uploads):
        _login(client, "ana")
        line = _added(client)
        _saved(client, _photo_url(line["id"]))
        resp = _patch(client, line["id"], line_type="rango", plate_to="ABC124", quantity=2)
        assert resp.status_code == 200, resp.get_json()
        assert resp.get_json()["photos"] == NO_PHOTOS
        assert _files(uploads) == []

    def test_deleting_the_line_deletes_the_files(self, client, people, uploads):
        _login(client, "ana")
        line = _added(client)
        _saved(client, _photo_url(line["id"]))
        _saved(client, _photo_url(line["id"], "back"), PNG)
        assert _delete(client, line["id"]).status_code == 204
        assert _files(uploads) == []

    def test_a_range_takes_no_photos(self, client, people, uploads):
        _login(client, "ana")
        line = _added(client, line_type="rango", plate_to="ABC124", quantity=2)
        _assert_error(_put(client, _photo_url(line["id"])), 409, "photo_on_range")
        assert _files(uploads) == []

    @pytest.mark.parametrize(("content", "message"), [
        (b"%PDF-1.7", "no es una foto válida"),
        (b"", "está vacía"),
        (JPEG + b"0" * (5 * MB), "5 MB"),
    ], ids=["pdf", "empty", "too-heavy"])
    def test_a_bad_file_keeps_the_stored_photo(self, client, people, uploads, content, message):
        _login(client, "ana")
        url = _photo_url(_added(client)["id"])
        _saved(client, url)
        error = _assert_error(_put(client, url, content), 400, "invalid_fields")
        assert message in error["fields"]["file"]
        assert _files(uploads) == [JPEG]

    def test_no_file_an_unknown_side_and_a_missing_header(self, client, people, uploads):
        _login(client, "ana")
        line_id = _added(client)["id"]
        _assert_error(client.put(_photo_url(line_id), headers=XHR), 400, "invalid_fields")
        _assert_error(_put(client, _photo_url(line_id, "used_plates")), 404, "not_found")
        assert _put(client, _photo_url(line_id), headers={}).status_code == 403
        assert _files(uploads) == []

    def test_a_failed_save_leaves_no_new_file(self, client, people, uploads, monkeypatch):
        _login(client, "ana")
        url = _photo_url(_added(client)["id"])
        _saved(client, url)

        def fail(*args, **kwargs):
            raise psycopg.OperationalError("down")

        monkeypatch.setattr(repository, "insert_line_photo", fail)
        monkeypatch.setitem(client.application.config, "PROPAGATE_EXCEPTIONS", False)
        assert _put(client, url, PNG).status_code >= 500
        assert _files(uploads) == [JPEG]
        assert client.get(url).data == JPEG

    @pytest.mark.parametrize("username", ["alberto", "beto"])
    def test_another_user_never_reaches_it(self, client, people, uploads, username):
        _login(client, "ana")
        url = _photo_url(_added(client)["id"])
        _saved(client, url)
        _login(client, username)
        _assert_error(client.get(url), 404, "not_found")
        _assert_error(_put(client, url, PNG), 404, "not_found")
        _assert_error(client.delete(url, headers=XHR), 404, "not_found")
        assert _files(uploads) == [JPEG]


class TestSentPedido:
    def test_after_sending_it_is_read_only(self, client, people, uploads):
        _login(client, "ana")
        line = _added(client)
        _saved(client, _photo_url(line["id"]))
        sent = _submit(client).get_json()
        url = _photo_url(line["id"], pedido_id=sent["id"])
        assert sent["lines"][0]["photos"]["front"].startswith(url)
        assert client.get(url).data == JPEG
        _assert_error(client.get(_photo_url(line["id"])), 404, "not_found")
        _assert_error(_put(client, _photo_url(line["id"]), PNG), 404, "not_found")
        _assert_error(_put(client, url, PNG), 409, "pedido_not_editable")
        _assert_error(client.delete(url, headers=XHR), 409, "pedido_not_editable")
        assert _files(uploads) == [JPEG]

        _login(client, "alberto")
        assert client.get(url).data == JPEG
        _login(client, "beto")
        _assert_error(client.get(url), 404, "not_found")

    def test_a_returned_one_is_fixed_and_sent_again(self, client, db_conn, people, uploads):
        pedido_id = _sent_a(db_conn, people)
        line_id = _line_id(db_conn, pedido_id)
        _store_photo(db_conn, uploads, line_id, people)
        _return(db_conn, pedido_id)
        url = _photo_url(line_id, pedido_id=pedido_id)

        _login(client, "beto")
        _assert_error(_put(client, url, PNG), 404, "not_found")
        _login(client, "alberto")
        photos = _saved(client, url, PNG)["photos"]
        assert _files(uploads) == [PNG]
        assert client.post(f"{SENT}/{pedido_id}/submit", headers=XHR).get_json()["lines"][0]["photos"] == photos
        assert client.get(photos["front"]).data == PNG
        _assert_error(client.delete(url, headers=XHR), 409, "pedido_not_editable")

    def test_deleting_a_returned_line_or_making_it_a_range_deletes_the_files(self, client, db_conn, people, uploads):
        lines = [ParsedLine(line_type="placa", plate_type="CARRO PARTICULAR", plate_number=plate, quantity=1,
                            city="CALI") for plate in ("ABC123", "ABC200")]
        pedido_id = _sent_a(db_conn, people, *lines)
        _return(db_conn, pedido_id)
        _login(client, "ana")
        first, second = (line["id"] for line in client.get(f"{SENT}/{pedido_id}").get_json()["lines"])
        for line_id in (first, second):
            _saved(client, _photo_url(line_id, pedido_id=pedido_id))
        assert client.delete(f"{SENT}/{pedido_id}/lines/{first}", headers=XHR).status_code == 204
        assert len(_files(uploads)) == 1
        resp = client.patch(f"{SENT}/{pedido_id}/lines/{second}", headers=XHR, json={
            "line_type": "rango", "plate_type": "CARRO PARTICULAR", "plate_number": "ABC200", "plate_to": "ABC201",
            "quantity": 2, "city": "CALI",
        })
        assert resp.get_json()["photos"] == NO_PHOTOS
        assert _files(uploads) == []

    def test_a_line_of_another_pedido_is_not_found(self, client, db_conn, people, uploads):
        first, second = _sent_a(db_conn, people), _sent_a(db_conn, people, user="alberto")
        line_id = _line_id(db_conn, first)
        _store_photo(db_conn, uploads, line_id, people)
        _login(client, "ana")
        _assert_error(client.get(_photo_url(line_id, pedido_id=second)), 404, "not_found")


class TestStaff:
    def test_the_reviewer_sees_the_photos(self, client, db_conn, people, uploads):
        pedido_id = _sent_a(db_conn, people)
        line_id = _line_id(db_conn, pedido_id)
        _store_photo(db_conn, uploads, line_id, people)
        assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
        (line,) = client.get(f"{STAFF}/{pedido_id}").get_json()["lines"]
        assert line["photos"]["front"].startswith(f"{STAFF}/{pedido_id}/lines/{line_id}/photos/front?v=")
        assert line["photos"]["back"] is None
        assert client.get(line["photos"]["front"]).data == JPEG
        for path in (f"{pedido_id}/lines/{line_id}/photos/back", f"{pedido_id + 1}/lines/{line_id}/photos/front"):
            _assert_error(client.get(f"{STAFF}/{path}"), 404, "not_found")

    def test_an_open_pedido_is_not_shown(self, client, db_conn, people, uploads):
        _login(client, "ana")
        line = _added(client)
        _saved(client, _photo_url(line["id"]))
        pedido_id = _open(client)["id"]
        assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
        _assert_error(client.get(f"{STAFF}/{pedido_id}/lines/{line['id']}/photos/front"), 404, "not_found")

    def test_permissions(self, client, db_conn, people, uploads):
        pedido_id = _sent_a(db_conn, people)
        line_id = _line_id(db_conn, pedido_id)
        _store_photo(db_conn, uploads, line_id, people)
        staff_url = f"{STAFF}/{pedido_id}/lines/{line_id}/photos/front"
        portal_url = _photo_url(line_id, pedido_id=pedido_id)
        assert client.get(staff_url).status_code == 401
        assert client.get(portal_url).status_code == 401
        _login(client, "ana")
        assert client.get(staff_url).status_code == 403
        assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200
        assert client.get(staff_url).status_code == 403
        assert client.get(portal_url).status_code == 403
        log_in_without_permissions(client, db_conn)
        assert client.get(staff_url).status_code == 403
