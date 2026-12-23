"""Integration tests for POST /api/order-drafts (app/orders/drafts_api.py).

The contract under test: an uploaded pedido (PDF or Excel) or an approved
declaration answers 200 with a draft whose fields are those of POST
/api/orders, null for what is missing, and saves nothing. A bad file answers
400 invalid_file, an unknown declaration 404 and an unusable one 409
declaration_unusable with the order that attended it.

The file failures and the access rules shared with POST /api/plate-lookups
are tested here for both endpoints.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

import io
import logging
import zipfile
from datetime import date, timedelta
from decimal import Decimal

import pytest
from psycopg.rows import tuple_row

from app.customers import repository as customers_repository
from app.declarations import repository as declarations_repository
from app.declarations import service as decl
from app.orders import drafts, service
from app.orders.pdf_extract import ParsedLine, ParsedPedido, PdfExtractError
from app.orders.pedido_upload import parse_uploaded_pedido
from app.orders.schemas import OrderCreate, OrderCustomerIn, OrderLineIn
from app.pricing import repository as pricing_repository
from tests.api._helpers import api_login, api_post
from tests.api.test_orders_api import _order
from tests.api.test_production_api import _assert_error, _custom_role_user
from tests.conftest import PUNTO_VENTA_PASSWORD, PUNTO_VENTA_USERNAME, TEST_PASSWORD, TEST_USERNAME
from tests.core.test_declarations import TODAY, _card, _input, _reviewer_id
from tests.declaration_fixtures import _submit_approved, two_card_declaration
from tests.pdf_fixtures import (
    build_pdf_with_unrelated_table,
    build_pdf_without_table,
    build_pedido_pdf,
    build_pedido_xlsx,
)

DRAFTS = "/api/order-drafts"
LOOKUPS = "/api/plate-lookups"
DRAFT_CUSTOMER_FIELDS = set(OrderCustomerIn.model_fields) - {"parent_customer_id"}
BOTH = pytest.mark.parametrize("url", [DRAFTS, LOOKUPS])
UNREADABLE = "No pudimos leer el archivo. Sube un PDF o un Excel (.xlsx)."
VOSEO = ("Subí", "Verificá", "Ingresá", "ingresá", "Completá", "completá", "completalo", "completala", "elegí",
         "elegila", "elegilo", "Elegí", "revisá", "Revisá", "corregila", "Abrilo", "guardalo", "volvé")
FULL = {
    "nit": "1117521679", "guia": "G-500", "fecha_entrega": "20/09/2026", "fecha_pago": "21/09/2026",
    "responsable": "JUAN PEREZ", "telefono": "3001234567", "recibe": "MARIA GOMEZ", "forma_pago": "efectivo",
    "observaciones": "ENTREGAR EN LA TARDE",
}


def _upload(client, data: bytes, *, url: str = DRAFTS, filename: str = "pedido.pdf", mimetype: str | None = None):
    file = (io.BytesIO(data), filename, mimetype) if mimetype else (io.BytesIO(data), filename)
    return api_post(client, url, data={"file": file}, content_type="multipart/form-data")


def _draft(resp) -> dict:
    assert resp.status_code == 200, resp.get_json()
    assert resp.headers["Cache-Control"] == "no-store"
    body = resp.get_json()
    assert set(body) == {
        "header", "customer_id", "customer", "lines", "notices", "existing_orders", "declaration_id", "exempt_plates",
        "customer_pedido_id",
    }
    for notice in body["notices"]:
        assert set(notice) == {"field", "message"}
        assert "—" not in notice["message"] and "(s)" not in notice["message"]
    assert set(body["header"]) == set(service.DRAFT_HEADER_FIELDS)
    assert set(body["customer"]) == DRAFT_CUSTOMER_FIELDS
    assert all(set(line) == set(OrderLineIn.model_fields) for line in body["lines"])
    return body


def _line(**fields) -> dict:
    return {
        "line_type": "placa", "plate_type": None, "plate_number": None, "plate_to": None, "quantity": 1,
        "city": None, "reason": None, "vehicle_brand": None, "unit_price": None, **fields,
    }


def _notices(body: dict) -> list[tuple[str | None, str]]:
    return [(notice["field"], notice["message"]) for notice in body["notices"]]


def _counts(db_conn) -> list[int]:
    counts = []
    with db_conn.cursor(row_factory=tuple_row) as cur:
        for table in ("production_orders", "plates", "customers", "declarations"):
            cur.execute(f"SELECT count(*) FROM {table}")
            counts.append(cur.fetchone()[0])
    return counts


def _zip_without_a_workbook() -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as zf:
        zf.writestr("doc.txt", "hola")
    return buffer.getvalue()


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


class TestFileDraft:
    @pytest.mark.parametrize("build", [build_pedido_pdf, build_pedido_xlsx])
    def test_header_customer_and_lines(self, admin, build):
        pricing_lines = [
            _line(plate_type="MOTO PARTICULAR", plate_number="ABC12D"),
            _line(plate_type="MOTO PARTICULAR", plate_number="EFG34H"),
            _line(plate_type="CARRO PÚBLICO", plate_number="PUB100", quantity=2, city="PALMIRA"),
            _line(line_type="rango", plate_type="CARRO PARTICULAR", plate_number="RNG001", plate_to="RNG009",
                  quantity=9),
        ]
        body = _draft(_upload(admin, build(**FULL)))
        assert body["header"] == {
            "order_date": "2026-08-11", "order_number": "9001", "requested_by": "CLIENTE DEMO",
            "receipt_type": None, "receipt_number": None, "payment_method": "EFECTIVO",
            "tracking_number": "G-500", "client_order_number": "77", "delivery_date": "2026-09-20",
            "payment_date": "2026-09-21", "dispatched_by": "JUAN PEREZ", "received_by": "MARIA GOMEZ",
            "notes": "ENTREGAR EN LA TARDE",
        }
        assert body["customer"] == {
            **dict.fromkeys(DRAFT_CUSTOMER_FIELDS), "document_number": "1117521679", "phone": "3001234567",
        }
        assert body["lines"] == pricing_lines
        assert body["existing_orders"] == []
        assert body["declaration_id"] is None
        assert body["exempt_plates"] == []

    def test_the_price_stays_null_even_with_a_tariff(self, admin, db_conn):
        pricing_repository.set_price(db_conn, "MOTO PARTICULAR", Decimal("90000"), "t")
        body = _draft(_upload(admin, build_pedido_pdf()))
        assert {line["unit_price"] for line in body["lines"]} == {None}

    def test_each_unknown_field_is_null_with_one_notice(self, admin):
        body = _draft(_upload(admin, build_pedido_pdf(
            order_date="POR CONFIRMAR", lines=[{"item": "1", "placa": "ABC123"}],
        )))
        assert body["header"]["order_date"] is None
        assert body["header"]["payment_method"] is None
        assert body["lines"][0]["plate_type"] is None
        assert _notices(body) == [
            ("order_date", "No pudimos leer la fecha del pedido. Elígela antes de guardar."),
            ("payment_method", "El archivo no indica la forma de pago. Elígela antes de guardar."),
            ("lines.0.plate_type", "El archivo no marca el tipo de placa. Elígelo antes de guardar."),
        ]

    def test_each_line_without_a_type_has_its_own_notice(self, admin):
        body = _draft(_upload(admin, build_pedido_pdf(forma_pago="EFECTIVO", order_date="01/01/2026", lines=[
            {"item": "1", "placa": "ABC123"},
            {"item": "2", "placa": "KWD91G", "tipo": "MOTO"},
            {"item": "3", "placa": "DEF456"},
        ])))
        message = "El archivo no marca el tipo de placa. Elígelo antes de guardar."
        assert _notices(body) == [("lines.0.plate_type", message), ("lines.2.plate_type", message)]

    def test_an_unknown_payment_method_is_null_with_a_notice(self, admin):
        body = _draft(_upload(admin, build_pedido_pdf(forma_pago="BITCOIN")))
        assert body["header"]["payment_method"] is None
        assert "payment_method" in [field for field, _ in _notices(body)]

    def test_the_customer_id_is_the_stored_customer_of_that_name(self, admin, db_conn):
        assert _draft(_upload(admin, build_pedido_pdf()))["customer_id"] is None
        customer_id = customers_repository.resolve_or_create_customer(db_conn, "CLIENTE DEMO", phone="1")
        body = _draft(_upload(admin, build_pedido_pdf(client="Cliente  demo", telefono="3001234567")))
        assert body["customer_id"] == customer_id
        # The file's values, not the stored ones: the form decides which win.
        assert body["customer"]["phone"] == "3001234567"

    def test_a_complete_pedido_has_no_notice(self, admin):
        assert _draft(_upload(admin, build_pedido_pdf(**FULL, order_date="01/01/2026")))["notices"] == []

    def test_a_city_outside_the_list_is_null_with_a_notice(self, admin):
        body = _draft(_upload(admin, build_pedido_pdf(forma_pago="EFECTIVO", order_date="01/01/2026", lines=[
            {"item": "1", "placa": "PUB100", "ciudad": "CIUDAD FALSA", "tipo": "PÚBLICA"},
        ])))
        assert body["lines"][0]["city"] is None
        assert _notices(body) == [
            ("lines.0.city", "La ciudad «CIUDAD FALSA» no está en la lista. Elígela antes de guardar."),
        ]

    def test_a_missing_number_and_client_and_a_future_date(self, admin):
        future = date.today() + timedelta(days=30)
        body = _draft(_upload(admin, build_pedido_pdf(
            order_number="", client="", order_date=future.isoformat(), forma_pago="EFECTIVO",
        )))
        assert body["header"]["order_number"] is None and body["header"]["requested_by"] is None
        assert body["header"]["order_date"] == future.isoformat()
        assert body["customer_id"] is None
        assert _notices(body) == [
            ("order_number", "No pudimos leer el N.º de pedido. Escríbelo antes de guardar."),
            ("order_date", f"La fecha del archivo ({future:%d/%m/%Y}) es futura. Corrígela antes de guardar."),
            ("requested_by", "No pudimos leer el cliente. Elígelo antes de guardar."),
        ]
        assert body["existing_orders"] == []

    def test_existing_orders_are_those_with_exactly_that_number(self, admin, db_conn):
        order_id = _order(db_conn, "9001", requested_by="ANA", order_date=date(2026, 1, 2))
        _order(db_conn, "90011")
        body = _draft(_upload(admin, build_pedido_pdf()))
        assert body["existing_orders"] == [
            {"id": order_id, "order_number": "9001", "order_date": "2026-01-02", "customer": "ANA"},
        ]

    def test_a_completed_draft_creates_the_order(self, admin):
        draft = _draft(_upload(admin, build_pedido_pdf(order_date="01/01/2026", lines=[
            {"item": "1", "placa": "ABC12D", "tipo": "MOTO"},
            {"item": "2", "rango_ini": "RNG001", "rango_fin": "RNG009", "cant": "9", "tipo": "PARTICULAR"},
        ])))
        body = {**draft["header"], **{key: draft[key] for key in ("customer", "lines", "declaration_id")}}
        body["payment_method"] = "EFECTIVO"
        body["customer"] |= {"document_type": "CÉDULA", "document_number": "1000000001"}
        for line in body["lines"]:
            line["city"] = "CALI"
        OrderCreate.model_validate(body)
        resp = api_post(admin, "/api/orders", json=body)
        assert resp.status_code == 201, resp.get_json()
        assert resp.get_json()["order_number"] == "9001"


class TestDeclarationDraft:
    def test_two_cards(self, admin, db_conn):
        pricing_repository.set_price(db_conn, "CARRO PARTICULAR", Decimal("180000"), "t")
        declaration_id = two_card_declaration(db_conn)
        body = _draft(api_post(admin, DRAFTS, json={"declaration_id": declaration_id}))
        assert body["header"] == {
            **dict.fromkeys(service.DRAFT_HEADER_FIELDS),
            "order_date": service.today_iso(), "requested_by": "MARIA LOPEZ",
        }
        customer = body["customer"]
        assert (customer["document_number"], customer["phone"], customer["email"]) == (
            "1020304050", "3001112233", "maria@example.com",
        )
        assert body["lines"] == [
            _line(plate_type="CARRO PARTICULAR", plate_number="ABC123", quantity=2, city="MEDELLÍN",
                  reason="DETERIORO", vehicle_brand="MAZDA", unit_price=180000),
            _line(plate_type="MOTO PARTICULAR", plate_number="KWD91G", city="MEDELLÍN", reason="PÉRDIDA",
                  vehicle_brand="HONDA"),
        ]
        assert type(body["lines"][0]["unit_price"]) is int
        assert _notices(body) == [
            ("order_number", "Escribe el N.º de pedido."), ("payment_method", "Elige la forma de pago."),
        ]
        customer_row = customers_repository.get_customer_by_name(db_conn, "MARIA LOPEZ")
        assert customer_row is not None and body["customer_id"] == customer_row.id
        assert body["existing_orders"] == []
        assert body["declaration_id"] == declaration_id
        assert body["exempt_plates"] == ["ABC123", "KWD91G"]

    def test_a_gestor_declaration_drafts_for_the_gestor(self, admin, db_conn):
        declaration_id = two_card_declaration(db_conn, gestor=True)
        body = _draft(api_post(admin, DRAFTS, json={"declaration_id": declaration_id}))
        assert body["header"]["requested_by"] == "GESTORIA SUR"
        assert body["customer"]["type"] == "GESTOR"
        gestor = customers_repository.get_customer_by_name(db_conn, "GESTORIA SUR")
        assert gestor is not None and body["customer_id"] == gestor.id

    def test_without_a_linked_customer_the_declarant_is_matched_by_name(self, admin, db_conn):
        declaration_id = two_card_declaration(db_conn)
        customer = customers_repository.get_customer_by_name(db_conn, "MARIA LOPEZ")
        assert customer is not None
        with db_conn.cursor() as cur:
            cur.execute("UPDATE declaration_cards SET customer_id = NULL WHERE declaration_id = %s", (declaration_id,))
        body = _draft(api_post(admin, DRAFTS, json={"declaration_id": declaration_id}))
        assert body["customer_id"] == customer.id
        assert "requested_by" not in [field for field, _ in _notices(body)]

        with db_conn.cursor() as cur:
            cur.execute("UPDATE customers SET name = 'OTRA PERSONA' WHERE id = %s", (customer.id,))
        body = _draft(api_post(admin, DRAFTS, json={"declaration_id": declaration_id}))
        assert (body["customer_id"], body["header"]["requested_by"]) == (None, "MARIA LOPEZ")
        assert "requested_by" in [field for field, _ in _notices(body)]

    def test_a_card_without_a_city_earns_a_notice(self, admin, db_conn):
        declaration_id = _submit_approved(db_conn, _input(cards=[
            _card(plate_number="ABC123", transit_license="LIC-1", registered_in=""),
        ]))
        body = _draft(api_post(admin, DRAFTS, json={"declaration_id": declaration_id}))
        assert body["lines"][0]["city"] is None
        assert _notices(body)[2:] == [
            ("lines.0.city", "Completa la ciudad: las placas de CARRO PARTICULAR son de una ciudad específica."),
        ]

    def test_a_completed_draft_creates_the_order_without_confirming_its_plates(self, admin, db_conn):
        _order(db_conn, "100", plates=({"plate_number": "ABC123"},))
        declaration_id = two_card_declaration(db_conn)
        draft = _draft(api_post(admin, DRAFTS, json={"declaration_id": declaration_id}))
        body = {
            **draft["header"], **{key: draft[key] for key in ("customer", "lines", "declaration_id")},
            "order_number": "7000", "payment_method": "EFECTIVO",
        }
        resp = api_post(admin, "/api/orders", json=body)
        assert resp.status_code == 201, resp.get_json()
        assert [d["id"] for d in resp.get_json()["declarations"]] == [declaration_id]

    @pytest.mark.parametrize("declaration_id", [999_999, 0, -1, service.MAX_DECLARATION_ID + 1, 10**30])
    def test_unknown(self, admin, declaration_id):
        _assert_error(api_post(admin, DRAFTS, json={"declaration_id": declaration_id}), 404, "not_found")

    def _refused(self, client, declaration_id: int) -> dict:
        resp = api_post(client, DRAFTS, json={"declaration_id": declaration_id})
        error = _assert_error(resp, 409, "declaration_unusable")
        assert set(error) == {"code", "message", "attended_order"}
        return error

    def test_pending_rejected_and_not_notarized(self, admin, db_conn):
        pending = decl.submit_declaration(db_conn, _input(), today=TODAY).declaration_id
        error = self._refused(admin, pending)
        assert "pendiente de revisión" in error["message"] and error["attended_order"] is None
        decl.reject_declaration(db_conn, pending, _reviewer_id(db_conn), "no corresponde")
        error = self._refused(admin, pending)
        assert "fue rechazada" in error["message"] and error["attended_order"] is None
        error = self._refused(admin, two_card_declaration(db_conn, notarized=False))
        assert "autenticación notarial" in error["message"] and error["attended_order"] is None
        undone = two_card_declaration(db_conn)
        declarations_repository.set_declaration_notarized_received(db_conn, undone, received_by=None, received=False)
        assert "autenticación notarial" in self._refused(admin, undone)["message"]

    def test_attended(self, admin, db_conn):
        declaration_id = two_card_declaration(db_conn)
        order_id = _order(db_conn, "5555")
        declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
        error = self._refused(admin, declaration_id)
        assert "ya fue atendida por el pedido 5555" in error["message"]
        assert error["attended_order"] == {"id": order_id, "order_number": "5555"}


class TestBadBodies:
    @pytest.mark.parametrize("body", [
        [], [5], {}, {"declaration_id": None}, {"declaration_id": "5"}, {"declaration_id": True},
        {"declaration_id": 5.0}, "5",
    ])
    def test_json(self, admin, body):
        _assert_error(api_post(admin, DRAFTS, json=body), 400, "invalid_body")

    def test_other_content_types(self, admin):
        for kwargs in (
            {}, {"data": "{", "content_type": "application/json"}, {"data": {"declaration_id": "5"}},
            {"data": build_pedido_pdf(), "content_type": "application/pdf"},
        ):
            _assert_error(api_post(admin, DRAFTS, **kwargs), 400, "invalid_body")


@BOTH
class TestBadFiles:
    @pytest.mark.parametrize("data", [
        b"", b"hola mundo", b"\xd0\xcf\x11\xe0" + b"\0" * 32, build_pedido_pdf()[:600], _zip_without_a_workbook(),
        build_pdf_without_table(), build_pdf_with_unrelated_table(), build_pedido_pdf(lines=[{"item": "1"}]),
    ], ids=["empty", "text", "xls", "truncated", "zip", "no-table", "other-table", "no-plates"])
    def test_unreadable_file(self, admin, url, data):
        message = _assert_error(_upload(admin, data, url=url), 400, "invalid_file")["message"]
        with pytest.raises(PdfExtractError) as exc:
            parse_uploaded_pedido(data)
        assert message == str(exc.value)

    def test_missing_part(self, admin, url):
        for data in ({}, {"file": "texto"}, {"pdf": (io.BytesIO(build_pedido_pdf()), "pedido.pdf")}):
            resp = api_post(admin, url, data=data, content_type="multipart/form-data")
            assert _assert_error(resp, 400, "invalid_file")["message"] == "Elige un archivo (PDF o Excel) para subir."

    def test_a_parser_crash_is_logged_and_answers_400(self, admin, url, monkeypatch, caplog):
        def crash(_data):
            raise RuntimeError("boom")

        monkeypatch.setattr("app.orders.pedido_upload.parse_uploaded_pedido", crash)
        with caplog.at_level(logging.ERROR):
            resp = _upload(admin, b"%PDF", url=url)
        assert _assert_error(resp, 400, "invalid_file")["message"] == UNREADABLE
        assert any(r.exc_info and "Unexpected failure" in r.message for r in caplog.records)

    def test_characters_postgres_cannot_store_are_dropped(self, admin, url, monkeypatch):
        bad = "\0" + chr(0xD800)
        pedido = ParsedPedido(
            order_number=f"90{bad}01", requested_by=bad, notes=f"A{bad}B",
            lines=[ParsedLine(line_type="placa", plate_type="MOTO PARTICULAR", plate_number=f"ABC{bad}12D"),
                   ParsedLine(line_type="placa", plate_type="MOTO PARTICULAR", plate_number=bad, city=bad)],
        )
        monkeypatch.setattr("app.orders.pedido_upload.parse_uploaded_pedido", lambda _data: pedido)
        resp = _upload(admin, b"%PDF", url=url)
        assert resp.status_code == 200
        body = resp.get_json()
        if url == LOOKUPS:
            assert body == {"items": [{"plate_number": "ABC12D", "orders": []}]}
        else:
            assert (body["header"]["order_number"], body["header"]["requested_by"], body["header"]["notes"]) == (
                "9001", None, "AB",
            )
            assert [line["plate_number"] for line in body["lines"]] == ["ABC12D", None]

    def test_the_content_decides_not_the_name(self, admin, url):
        for data in (build_pedido_pdf(), build_pedido_xlsx()):
            assert _upload(admin, data, url=url, filename="pedido.txt", mimetype="text/plain").status_code == 200

    def test_too_large(self, admin, url):
        resp = _upload(admin, b"%PDF" + b"0" * (12 * 1024 * 1024), url=url)
        assert "12 MB" in _assert_error(resp, 413, "payload_too_large")["message"]


@BOTH
class TestAccess:
    def test_needs_a_token(self, client, clean_db, url):
        _assert_error(_upload(client, build_pedido_pdf(), url=url), 401, "not_authenticated")

    def test_needs_the_requested_with_header(self, admin, url):
        resp = admin.post(
            url, data={"file": (io.BytesIO(build_pedido_pdf()), "pedido.pdf")}, content_type="multipart/form-data",
        )
        _assert_error(resp, 403, "missing_requested_with")

    def test_needs_its_own_permission(self, client, db_conn, url):
        needed, other = ("orders.capture", "records.view") if url == DRAFTS else ("records.view", "orders.capture")
        _custom_role_user(db_conn, (other,))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        _assert_error(_upload(client, build_pedido_pdf(), url=url), 403, "forbidden")
        assert needed not in client.get("/api/auth/me").get_json()["permissions"]


def test_nothing_is_written(admin, db_conn, monkeypatch, tmp_path):
    monkeypatch.setenv("UPLOADS_DIR", str(tmp_path))
    declaration_id = two_card_declaration(db_conn)
    before = _counts(db_conn)
    for resp in (
        _upload(admin, build_pedido_pdf()),
        api_post(admin, DRAFTS, json={"declaration_id": declaration_id}),
        _upload(admin, build_pedido_xlsx(), url=LOOKUPS),
    ):
        assert resp.status_code == 200
    assert _counts(db_conn) == before
    declaration = declarations_repository.get_declaration(db_conn, declaration_id)
    assert declaration is not None and declaration.production_order_id is None
    assert list(tmp_path.iterdir()) == []


def test_no_message_or_notice_uses_voseo(db_conn):
    texts: list[str] = [UNREADABLE]
    for data in (
        b"", b"hola", b"\xd0\xcf\x11\xe0", b"%PDF-roto", _zip_without_a_workbook(), build_pdf_without_table(),
        build_pdf_with_unrelated_table(), build_pedido_pdf(lines=[{"item": "1"}]),
    ):
        with pytest.raises(PdfExtractError) as exc:
            parse_uploaded_pedido(data)
        texts.append(str(exc.value))
    with pytest.raises(PdfExtractError) as exc:
        ParsedPedido().to_rows()
    texts.append(str(exc.value))

    line = ParsedLine(line_type="placa", plate_type="")
    for order_date in (None, date(2999, 1, 1)):
        pedido = ParsedPedido(order_date=order_date, lines=[line])
        texts += [notice.message for notice in drafts.draft_from_pedido(db_conn, pedido).notices]

    # Every declaration notice: no saved customer, an unknown type and a card without a city.
    declaration_id = two_card_declaration(db_conn)
    with db_conn.cursor() as cur:
        cur.execute(
            "UPDATE declaration_cards SET customer_id = NULL, registered_in = NULL WHERE declaration_id = %s",
            (declaration_id,),
        )
        cur.execute(
            "UPDATE declaration_cards SET vehicle_type = 'TRACTOR' WHERE declaration_id = %s AND plate_number = 'KWD91G'",
            (declaration_id,),
        )
        cur.execute("UPDATE customers SET name = 'OTRA PERSONA' WHERE name = 'MARIA LOPEZ'")
    notices = drafts.draft_from_declaration(db_conn, declaration_id).notices
    assert [notice.field for notice in notices] == [
        "order_number", "payment_method", "requested_by", "lines.0.city", "lines.1.plate_type",
    ]
    texts += [notice.message for notice in notices]

    for text in texts:
        assert not [word for word in VOSEO if word in text], text
        assert "orden" not in text.lower() and "—" not in text, text
