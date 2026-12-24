"""Integration tests of the portal open-pedido API (app/portal/api.py,
issue #175): /api/portal/pedidos/open, its lines, the Excel import and the
submit. Customer A has two portal users (ana, alberto), customer B one
(beto); the tests check each one sees and changes only their own open pedido.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

import io
import re
from dataclasses import dataclass

import pytest
from werkzeug.security import generate_password_hash

from app.auth import repository as auth_repository
from app.orders.pdf_extract import ParsedLine, ParsedPedido
from app.portal import repository, service
from app.shared.normalize import validate_plate
from tests.api._helpers import XHR, api_login, api_post
from tests.conftest import PRODUCCION_PASSWORD, PRODUCCION_USERNAME, TEST_PASSWORD, TEST_USERNAME
from tests.pdf_fixtures import build_pedido_pdf, build_pedido_xlsx

PASSWORD = "portalpass123"
OPEN = "/api/portal/pedidos/open"
LINES = f"{OPEN}/lines"
IMPORT = f"{OPEN}/import"
SUBMIT = f"{OPEN}/submit"
EMPTY = {"id": None, "lines": [], "updated_at": None}
MSG_TOO_MANY_LINES = "Agregaste demasiadas placas en la última hora. Espera un rato e inténtalo de nuevo."
MSG_CITY = "Elige la ciudad (para las placas que no dependen de una ciudad usa COLOMBIA)."
# Two valid lines of a pedido Excel, each with its city.
XLSX_LINES = [
    {"item": "1", "placa": "XYZ12A", "tipo": "MOTO", "ciudad": "COLOMBIA"},
    {"item": "2", "rango_ini": "RNG001", "rango_fin": "RNG009", "cant": "9", "tipo": "PARTICULAR", "ciudad": "NEIVA"},
]


@dataclass
class _People:
    customer_a: int
    customer_b: int
    ana: int
    alberto: int
    beto: int


@pytest.fixture
def people(db_conn) -> _People:
    """Customer A with two portal users (ana, alberto), customer B with one (beto)."""
    customers = []
    with db_conn.cursor() as cur:
        for name in ("GESTORIA A", "GESTORIA B"):
            cur.execute("INSERT INTO customers (name) VALUES (%s) RETURNING id", (name,))
            customers.append(cur.fetchone()["id"])
    users = []
    for username, customer_id in (("ana", customers[0]), ("alberto", customers[0]), ("beto", customers[1])):
        user_id = auth_repository.create_user(
            db_conn, username=username, password_hash=generate_password_hash(PASSWORD), roles=["customer"],
        )
        with db_conn.cursor() as cur:
            cur.execute("UPDATE users SET customer_id = %s WHERE id = %s", (customer_id, user_id))
        users.append(user_id)
    db_conn.commit()
    return _People(*customers, *users)


def _login(client, username: str) -> None:
    assert api_login(client, username, PASSWORD).status_code == 200


def _body(**fields) -> dict:
    return {
        "line_type": "placa", "plate_type": "CARRO PARTICULAR", "plate_number": "abc 123", "plate_to": None,
        "quantity": 1, "city": "Bogotá", **fields,
    }


def _add(client, **fields):
    return api_post(client, LINES, json=_body(**fields))


def _added(client, **fields) -> dict:
    resp = _add(client, **fields)
    assert resp.status_code == 201, resp.get_json()
    assert resp.headers["Cache-Control"] == "no-store"
    return resp.get_json()


def _patch(client, line_id: int, headers=XHR, **fields):
    return client.patch(f"{LINES}/{line_id}", json=_body(**fields), headers=headers)


def _delete(client, line_id: int, headers=XHR):
    return client.delete(f"{LINES}/{line_id}", headers=headers)


def _import(client, data: bytes, headers=XHR):
    return client.post(
        IMPORT, data={"file": (io.BytesIO(data), "pedido.xlsx")}, content_type="multipart/form-data", headers=headers,
    )


def _submit(client, payment_method="transferencia"):
    return api_post(client, SUBMIT, json={"payment_method": payment_method})


def _open(client) -> dict:
    resp = client.get(OPEN)
    assert resp.status_code == 200
    assert resp.headers["Cache-Control"] == "no-store"
    return resp.get_json()


def _assert_error(resp, status: int, code: str) -> dict:
    assert resp.status_code == status, resp.get_json()
    assert resp.headers["Cache-Control"] == "no-store"
    error = resp.get_json()["error"]
    assert error["code"] == code
    return error


def _count(db_conn, table: str) -> int:
    with db_conn.cursor() as cur:
        cur.execute(f"SELECT count(*) AS n FROM {table}")
        return int(cur.fetchone()["n"])


def _seed_lines(db_conn, people: _People, n: int, *, hours_ago: int = 0) -> int:
    """Ana's open pedido with `n` lines added `hours_ago` hours ago."""
    pedido_id = repository.create_open_pedido(db_conn, customer_id=people.customer_a, user_id=people.ana)
    line = ParsedLine(line_type="placa", plate_type="CARRO PARTICULAR", plate_number="SEE001", city="CALI")
    assert repository.add_lines(
        db_conn, pedido_id, customer_id=people.customer_a, user_id=people.ana, lines=[line] * n,
    )
    with db_conn.cursor() as cur:
        cur.execute(
            "UPDATE customer_pedido_lines SET added_at = LOCALTIMESTAMP - make_interval(hours => %s) "
            "WHERE customer_pedido_id = %s",
            (hours_ago, pedido_id),
        )
    db_conn.commit()
    return pedido_id


class TestGetOpenPedido:
    def test_no_open_pedido_answers_the_empty_one_and_creates_nothing(self, client, db_conn, people):
        _login(client, "ana")
        assert _open(client) == EMPTY
        assert _count(db_conn, "customer_pedidos") == 0

    def test_lines_in_the_order_added(self, client, people):
        _login(client, "ana")
        first = _added(client, plate_number="AAA111")
        second = _added(client, line_type="rango", plate_number="BBB100", plate_to="bbb 109", quantity=10)
        pedido = _open(client)
        assert isinstance(pedido["id"], int) and pedido["updated_at"]
        assert [line["id"] for line in pedido["lines"]] == [first["id"], second["id"]]
        assert pedido["lines"][1]["plate_to"] == "BBB109"


class TestCities:
    def test_a_line_accepts_every_listed_city(self, client, people):
        _login(client, "ana")
        items = client.get("/api/portal/cities").get_json()["items"]
        assert {"COLOMBIA", "PALMIRA"} <= set(items)
        assert _added(client, city="palmira")["city"] in items

    def test_an_unlisted_city_is_refused(self, client, people):
        _login(client, "ana")
        error = _assert_error(_add(client, city="XX"), 400, "invalid_fields")
        assert "no está en la lista" in error["fields"]["city"]


class TestAddLine:
    def test_adds_the_cleaned_line_and_creates_the_open_pedido_once(self, client, db_conn, people):
        _login(client, "ana")
        line = _added(client)
        assert line["plate_number"] == "ABC123"
        assert line["city"] == "BOGOTÁ"
        assert line["plate_to"] is None and line["quantity"] == 1 and line["warnings"] == []
        assert set(line) == {
            "id", "line_type", "plate_type", "plate_number", "plate_to", "quantity", "city", "added_at", "warnings",
            "photos",
        }
        _added(client, plate_number="ABC124")
        with db_conn.cursor() as cur:
            cur.execute("SELECT customer_id, created_by, status FROM customer_pedidos")
            rows = cur.fetchall()
        assert rows == [{"customer_id": people.customer_a, "created_by": people.ana, "status": "open"}]
        assert _count(db_conn, "customer_pedido_lines") == 2

    def test_placa_drops_plate_to_and_plate_type_is_canonical(self, client, people):
        _login(client, "ana")
        line = _added(client, plate_type="carro publico", plate_to="ABC999")
        assert line["plate_type"] == "CARRO PÚBLICO"
        assert line["plate_to"] is None

    @pytest.mark.parametrize(("fields", "key"), [
        ({"line_type": "muestra"}, "line_type"),
        ({"plate_type": "BICICLETA"}, "plate_type"),
        ({"plate_type": ""}, "plate_type"),
        ({"plate_number": ""}, "plate_number"),
        ({"line_type": "rango", "plate_number": "ABC100", "plate_to": None}, "plate_to"),
        ({"line_type": "rango", "plate_number": "ABC100", "plate_to": "12"}, "plate_to"),
        ({"line_type": "rango", "plate_number": "ABC109", "plate_to": "ABC100", "quantity": 10}, "plate_to"),
        ({"line_type": "rango", "plate_number": "ABC100", "plate_to": "ABC109", "quantity": 7}, "quantity"),
        ({"quantity": 0}, "quantity"),
        ({"quantity": 1000}, "quantity"),
        ({"city": None}, "city"),
        ({"city": "  "}, "city"),
    ])
    def test_field_errors(self, client, db_conn, people, fields, key):
        _login(client, "ana")
        error = _assert_error(_add(client, **fields), 400, "invalid_fields")
        assert key in error["fields"]
        assert _count(db_conn, "customer_pedido_lines") == 0

    def test_plate_format_error_is_validate_plates_message(self, client, people):
        _login(client, "ana")
        error = _assert_error(_add(client, plate_number="12"), 400, "invalid_fields")
        with pytest.raises(ValueError) as exc:
            validate_plate("12", "CARRO PARTICULAR")
        assert error["fields"] == {"plate_number": str(exc.value)}

    def test_city_is_required(self, client, people):
        _login(client, "ana")
        error = _assert_error(_add(client, city=None), 400, "invalid_fields")
        assert error["fields"] == {"city": MSG_CITY}

    @pytest.mark.parametrize("body", [
        [], "x", {**_body(), "extra": 1}, {**_body(), "quantity": "2"}, {**_body(), "plate_number": 123},
        {key: value for key, value in _body().items() if key != "city"},
    ])
    def test_bad_body_is_invalid_body(self, client, people, body):
        _login(client, "ana")
        _assert_error(api_post(client, LINES, json=body), 400, "invalid_body")


class TestUpdateAndDeleteLine:
    def test_patch_replaces_the_line(self, client, people):
        _login(client, "ana")
        line = _added(client)
        resp = _patch(client, line["id"], line_type="rango", plate_number="ABC100", plate_to="ABC105", quantity=6,
                      city="cali")
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert (body["id"], body["line_type"], body["plate_number"], body["plate_to"], body["quantity"],
                body["city"]) == (line["id"], "rango", "ABC100", "ABC105", 6, "CALI")
        assert body["added_at"] == line["added_at"]

    def test_patch_field_errors_and_bad_body(self, client, people):
        _login(client, "ana")
        line = _added(client)
        error = _assert_error(_patch(client, line["id"], plate_number="12"), 400, "invalid_fields")
        assert set(error["fields"]) == {"plate_number"}
        error = _assert_error(_patch(client, line["id"], city=""), 400, "invalid_fields")
        assert error["fields"] == {"city": MSG_CITY}
        resp = client.patch(f"{LINES}/{line['id']}", json={**_body(), "x": 1}, headers=XHR)
        _assert_error(resp, 400, "invalid_body")

    def test_delete_removes_the_line_and_keeps_the_pedido(self, client, people):
        _login(client, "ana")
        line = _added(client)
        resp = _delete(client, line["id"])
        assert resp.status_code == 204
        assert resp.data == b""
        assert resp.headers["Cache-Control"] == "no-store"
        pedido = _open(client)
        assert pedido["lines"] == [] and pedido["id"] is not None

    def test_unknown_line_is_404(self, client, people):
        _login(client, "ana")
        _added(client)
        _assert_error(_patch(client, 9999), 404, "not_found")
        _assert_error(_delete(client, 9999), 404, "not_found")

    def test_line_of_a_returned_pedido_is_404(self, client, db_conn, people):
        _login(client, "ana")
        line = _added(client)
        sent = _submit(client).get_json()
        assert repository.return_pedido(db_conn, sent["id"], returned_by=people.alberto, return_note="Falta")
        db_conn.commit()
        _assert_error(_patch(client, line["id"]), 404, "not_found")
        _assert_error(_delete(client, line["id"]), 404, "not_found")


class TestIsolation:
    def test_another_customers_line_is_404_and_never_shown(self, client, people):
        _login(client, "beto")
        b_line = _added(client, plate_number="BBB222")
        _login(client, "ana")
        _added(client)
        _assert_error(_patch(client, b_line["id"]), 404, "not_found")
        _assert_error(_delete(client, b_line["id"]), 404, "not_found")
        assert [line["plate_number"] for line in _open(client)["lines"]] == ["ABC123"]
        _login(client, "beto")
        assert [line["plate_number"] for line in _open(client)["lines"]] == ["BBB222"]

    def test_another_user_of_the_customer_has_their_own_open_pedido(self, client, people):
        _login(client, "ana")
        ana_line = _added(client)
        _login(client, "alberto")
        assert _open(client) == EMPTY
        _assert_error(_patch(client, ana_line["id"]), 404, "not_found")
        _assert_error(_delete(client, ana_line["id"]), 404, "not_found")
        _login(client, "ana")
        assert [line["id"] for line in _open(client)["lines"]] == [ana_line["id"]]


class TestWarnings:
    def test_own_customer_duplicates_warn_and_other_customers_do_not(self, client, people):
        _login(client, "beto")
        _added(client)
        assert _submit(client).status_code == 200
        _login(client, "alberto")
        _added(client)
        number = _submit(client).get_json()["number"]

        _login(client, "ana")
        line = _added(client)
        assert line["warnings"] == [f"La placa ABC123 ya la enviaste en el {number}."]
        repeated = _added(client, line_type="rango", plate_number="ABC114", plate_to="abc123", quantity=10)
        assert repeated["warnings"] == [
            f"La placa ABC123 ya la enviaste en el {number}.",
            "La placa ABC123 ya está en otra línea de este pedido.",
        ]
        lines = _open(client)["lines"]
        assert lines[0]["warnings"] == [
            f"La placa ABC123 ya la enviaste en el {number}.",
            "La placa ABC123 ya está en otra línea de este pedido.",
        ]
        patched = _patch(client, line["id"], plate_number="QQQ111").get_json()
        assert patched["warnings"] == []

    def test_other_users_open_pedido_does_not_warn(self, client, people):
        _login(client, "alberto")
        _added(client)
        _login(client, "ana")
        assert _added(client)["warnings"] == []


class TestLineLimit:
    def test_the_301st_line_within_the_hour_is_429(self, client, db_conn, people):
        _seed_lines(db_conn, people, 300)
        _login(client, "ana")
        error = _assert_error(_add(client), 429, "too_many_lines")
        assert error["message"] == MSG_TOO_MANY_LINES
        assert _count(db_conn, "customer_pedido_lines") == 300

    def test_lines_older_than_an_hour_do_not_count(self, client, db_conn, people):
        _seed_lines(db_conn, people, 300, hours_ago=2)
        _login(client, "ana")
        assert _add(client).status_code == 201

    def test_an_import_past_the_limit_is_429(self, client, db_conn, people):
        _seed_lines(db_conn, people, 299)
        _login(client, "ana")
        _assert_error(_import(client, build_pedido_xlsx(lines=XLSX_LINES)), 429, "too_many_lines")
        assert _count(db_conn, "customer_pedido_lines") == 299


class TestImport:
    def test_appends_the_excel_lines_after_the_existing_ones(self, client, people):
        _login(client, "ana")
        existing = _added(client)
        resp = _import(client, build_pedido_xlsx(lines=XLSX_LINES))
        assert resp.status_code == 201, resp.get_json()
        assert resp.headers["Cache-Control"] == "no-store"
        pedido = resp.get_json()
        assert pedido["lines"][0]["id"] == existing["id"]
        assert [(line["line_type"], line["plate_type"], line["plate_number"], line["plate_to"], line["city"])
                for line in pedido["lines"][1:]] == [
            ("placa", "MOTO PARTICULAR", "XYZ12A", None, "COLOMBIA"),
            ("rango", "CARRO PARTICULAR", "RNG001", "RNG009", "NEIVA"),
        ]
        assert _open(client) == pedido

    def test_missing_file_is_invalid_file(self, client, people):
        _login(client, "ana")
        resp = client.post(IMPORT, data={}, content_type="multipart/form-data", headers=XHR)
        error = _assert_error(resp, 400, "invalid_file")
        assert error["message"] == "Elige el archivo Excel (.xlsx) del pedido para subir."

    def test_over_5_mb_is_file_too_large(self, client, people):
        _login(client, "ana")
        error = _assert_error(_import(client, b"PK\x03\x04" + b"0" * (5 * 1024 * 1024)), 400, "file_too_large")
        assert error["message"] == "El archivo pesa más de 5 MB. Sube solo el Excel del pedido."

    def test_a_pdf_is_invalid_file(self, client, people):
        _login(client, "ana")
        error = _assert_error(_import(client, build_pedido_pdf(lines=XLSX_LINES)), 400, "invalid_file")
        assert error["message"] == "Sube el Excel (.xlsx) del pedido."

    def test_an_old_xls_gets_its_hint(self, client, people):
        _login(client, "ana")
        error = _assert_error(_import(client, b"\xd0\xcf\x11\xe0" + b"0" * 100), 400, "invalid_file")
        assert ".xls" in error["message"]

    def test_the_parsers_error_is_invalid_file(self, client, people):
        _login(client, "ana")
        error = _assert_error(_import(client, build_pedido_xlsx(lines=[{"item": "1"}])), 400, "invalid_file")
        assert error["message"].startswith("No se encontró ninguna placa")

    def test_a_pedido_with_no_lines_is_invalid_file(self, client, people, monkeypatch):
        # The Excel parser refuses a table with no plates itself; this is the API's own guard.
        monkeypatch.setattr(service, "read_uploaded_pedido", lambda data, logger: ParsedPedido())
        _login(client, "ana")
        error = _assert_error(_import(client, build_pedido_xlsx(lines=XLSX_LINES)), 400, "invalid_file")
        assert error["message"] == "El Excel no tiene placas. Llena la tabla del pedido y vuelve a subirlo."

    def test_an_invalid_line_adds_nothing(self, client, db_conn, people):
        _login(client, "ana")
        lines = [
            XLSX_LINES[0],
            {"item": "2", "placa": "12", "tipo": "PARTICULAR", "ciudad": "NEIVA"},
            {"item": "3", "placa": "ABC123", "tipo": "PARTICULAR"},
            {"item": "4", "placa": "ABC124"},
        ]
        error = _assert_error(_import(client, build_pedido_xlsx(lines=lines)), 400, "invalid_fields")
        assert set(error["fields"]) == {"lines.1.plate_number", "lines.2.city", "lines.3.plate_type", "lines.3.city"}
        assert error["fields"]["lines.2.city"] == MSG_CITY
        assert _count(db_conn, "customer_pedido_lines") == 0
        assert _count(db_conn, "customer_pedidos") == 0


class TestSubmit:
    def test_sends_the_pedido_and_the_next_line_starts_a_new_one(self, client, db_conn, people):
        _login(client, "ana")
        line = _added(client)
        resp = _submit(client)
        assert resp.status_code == 200, resp.get_json()
        assert resp.headers["Cache-Control"] == "no-store"
        sent = resp.get_json()
        assert sent["status"] == "submitted"
        assert sent["payment_method"] == "TRANSFERENCIA"
        assert re.fullmatch(r"P-\d{4,}", sent["number"])
        assert sent["submitted_at"]
        assert [(item["id"], item["warnings"]) for item in sent["lines"]] == [(line["id"], [])]
        with db_conn.cursor() as cur:
            cur.execute("SELECT submitted_by, submitted_at, payment_method FROM customer_pedidos WHERE id = %s",
                        (sent["id"],))
            row = cur.fetchone()
        assert row["submitted_by"] == people.ana and row["submitted_at"] is not None
        assert row["payment_method"] == "TRANSFERENCIA"

        assert _open(client) == EMPTY
        _assert_error(_patch(client, line["id"]), 404, "not_found")
        _assert_error(_delete(client, line["id"]), 404, "not_found")
        _added(client)
        assert _open(client)["id"] not in (None, sent["id"])

    def test_credito_is_canonical(self, client, people):
        _login(client, "ana")
        _added(client)
        assert _submit(client, "credito").get_json()["payment_method"] == "CRÉDITO"

    def test_unknown_payment_method_is_a_field_error(self, client, people):
        _login(client, "ana")
        _added(client)
        error = _assert_error(_submit(client, "TARJETA"), 400, "invalid_fields")
        assert error["fields"] == {"payment_method": "Elige una forma de pago de la lista."}

    @pytest.mark.parametrize("body", [[], {}, {"payment_method": 1}, {"payment_method": "EFECTIVO", "x": 1}])
    def test_bad_body_is_invalid_body(self, client, people, body):
        _login(client, "ana")
        _assert_error(api_post(client, SUBMIT, json=body), 400, "invalid_body")

    def test_no_open_pedido_or_no_lines_is_409(self, client, people):
        _login(client, "ana")
        error = _assert_error(_submit(client), 409, "empty_pedido")
        assert error["message"] == "Agrega al menos una placa antes de enviar el pedido."
        line = _added(client)
        assert _delete(client, line["id"]).status_code == 204
        _assert_error(_submit(client), 409, "empty_pedido")


def _upload() -> dict:
    return {"data": {"file": (io.BytesIO(b"x"), "p.xlsx")}, "content_type": "multipart/form-data"}


# Every portal endpoint: (method, path, a function that gives the request kwargs).
REQUESTS = [
    ("get", OPEN, dict),
    ("post", LINES, lambda: {"json": _body()}),
    ("patch", f"{LINES}/1", lambda: {"json": _body()}),
    ("delete", f"{LINES}/1", dict),
    ("post", IMPORT, _upload),
    ("post", SUBMIT, lambda: {"json": {"payment_method": "EFECTIVO"}}),
]
IDS = [f"{method}-{path}" for method, path, _ in REQUESTS]
ENDPOINTS = pytest.mark.parametrize(("method", "path", "kwargs"), REQUESTS, ids=IDS)


class TestAuth:
    @ENDPOINTS
    def test_without_a_token_is_401(self, client, clean_db, method, path, kwargs):
        resp = getattr(client, method)(path, headers=XHR, **kwargs())
        _assert_error(resp, 401, "not_authenticated")

    @ENDPOINTS
    @pytest.mark.parametrize(("username", "password"), [
        (TEST_USERNAME, TEST_PASSWORD), (PRODUCCION_USERNAME, PRODUCCION_PASSWORD),
    ], ids=["admin", "production"])
    def test_staff_tokens_are_403(self, client, clean_db, method, path, kwargs, username, password):
        assert api_login(client, username, password).status_code == 200
        resp = getattr(client, method)(path, headers=XHR, **kwargs())
        _assert_error(resp, 403, "forbidden")

    @pytest.mark.parametrize(("method", "path", "kwargs"), REQUESTS[1:], ids=IDS[1:])
    def test_writes_without_the_header_are_403(self, client, people, method, path, kwargs):
        _login(client, "ana")
        resp = getattr(client, method)(path, **kwargs())
        _assert_error(resp, 403, "missing_requested_with")
