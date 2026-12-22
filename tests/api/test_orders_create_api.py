"""Integration tests for POST /api/orders (app/orders/api.py) and its
create_order service.

The contract under test:
- A valid body answers 201 with the created order in the GET /api/orders/<id>
  shape; the order is saved through app.orders.service.create_order.
- A field the save refuses answers 400 invalid_fields (`lines.<i>.<field>`
  for a line, i the 0-based index); an order number already used answers 409
  order_number_exists, plates already saved 409 duplicate_plates, an unusable
  declaration 409 declaration_unusable and a replace over a delivered order
  409 order_delivered. A refusal writes nothing.
- A declaration-backed order exempts the declaration's plates from the
  duplicate check and links the declaration to the id this call created.
- It needs orders.capture and X-Requested-With.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

import logging

import pytest
from psycopg.rows import tuple_row

from app.customers import repository as customers_repository
from app.declarations import repository as declarations_repository
from app.declarations import service as decl
from app.orders import repository as orders_repository
from app.orders import service
from app.production import repository as production_repository
from tests.api._helpers import api_login, api_post
from tests.api.test_orders_api import DETAIL_KEYS, _order
from tests.api.test_production_api import _assert_error, _custom_role_user
from tests.conftest import PUNTO_VENTA_PASSWORD, PUNTO_VENTA_USERNAME, TEST_PASSWORD, TEST_USERNAME
from tests.core.test_declarations import TODAY, _card, _input, _reviewer_id
from tests.declaration_fixtures import two_card_declaration

URL = "/api/orders"
DOC = {"document_type": "CÉDULA", "document_number": "1000000001"}


def _line(**fields) -> dict:
    return {"line_type": "placa", "plate_type": "CARRO PARTICULAR", "plate_number": "AAA111", "city": "BOGOTA",
            **fields}


def _body(**overrides) -> dict:
    """A valid one-plate order; `overrides` replace top-level keys."""
    return {
        "order_date": "2026-01-01", "order_number": "3000", "requested_by": "PEDRO",
        "payment_method": "OTROS", "customer": dict(DOC), "lines": [_line()],
        **overrides,
    }


def _declaration_body(declaration_id: int, /, **overrides) -> dict:
    """The order two_card_declaration's pre-filled form would send."""
    return _body(**{
        "order_number": "7000", "requested_by": "MARIA LOPEZ", "payment_method": "EFECTIVO",
        "declaration_id": declaration_id,
        "lines": [
            _line(plate_number="ABC123", quantity=2, city="CALI"),
            _line(plate_type="MOTO PARTICULAR", plate_number="KWD91G", city="COLOMBIA"),
        ],
        **overrides,
    })


def _post(client, body):
    return api_post(client, URL, json=body)


def _created(resp) -> dict:
    assert resp.status_code == 201, resp.get_json()
    assert resp.headers["Cache-Control"] == "no-store"
    return resp.get_json()


def _count(db_conn, table: str = "production_orders") -> int:
    with db_conn.cursor(row_factory=tuple_row) as cur:
        cur.execute(f"SELECT count(*) FROM {table}")
        return cur.fetchone()[0]


def _order_ids(db_conn, order_number: str) -> list[int]:
    return [o.id for o in orders_repository.find_orders_by_number(db_conn, order_number)]


def _linked_order(db_conn, declaration_id: int) -> int | None:
    declaration = declarations_repository.get_declaration(db_conn, declaration_id)
    assert declaration is not None
    return declaration.production_order_id


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


class TestCreate:
    def test_one_plate_answers_the_get_shape(self, admin, db_conn):
        body = _created(_post(admin, _body()))
        assert set(body) == DETAIL_KEYS
        assert body["order_number"] == "3000"
        assert body["requested_by"] == "PEDRO"
        assert body["payment_method"] == "OTROS"
        assert [(p["plate_number"], p["plate_type"], p["quantity"], p["city"]) for p in body["plates"]] == [
            ("AAA111", "CARRO PARTICULAR", 1, "BOGOTÁ"),
        ]
        assert body["customer"]["document_number"] == "1000000001"
        got = admin.get(f"{URL}/{body['id']}").get_json()
        assert set(got) == set(body)
        assert got == body

    def test_the_point_of_sale_with_only_orders_capture_may_create(self, client, db_conn):
        _custom_role_user(db_conn, ("orders.capture",))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        assert _post(client, _body()).status_code == 201

    def test_rango(self, admin):
        body = _created(_post(admin, _body(lines=[_line(line_type="rango", plate_number="AAA100", plate_to="AAA105",
                                                         quantity=6)])))
        plate = body["plates"][0]
        assert (plate["plate_number"], plate["plate_to"], plate["quantity"]) == ("AAA100", "AAA105", 6)

    def test_reposicion(self, admin):
        body = _created(_post(admin, _body(lines=[_line(line_type="reposicion", quantity=30)])))
        plate = body["plates"][0]
        assert plate["is_batch_replacement"] is True
        assert (plate["plate_number"], plate["quantity"]) == (None, 30)

    def test_anulada_orden_needs_no_city(self, admin):
        body = _created(_post(admin, _body(lines=[_line(line_type="anulada_orden", city=None)])))
        assert body["is_voided"] is True
        assert body["plates"][0]["plate_number"] is None

    def test_muestra_defaults_to_muestra(self, admin):
        body = _created(_post(admin, _body(lines=[_line(line_type="muestra", plate_number=None)])))
        assert body["plates"][0]["plate_number"] == "MUESTRA"

    def test_per_line_city_reason_brand_and_price(self, admin):
        body = _created(_post(admin, _body(lines=[
            _line(city="CALI", reason="DETERIORO", vehicle_brand="MAZDA", unit_price=180000),
            _line(plate_number="BBB222", city="PASTO", reason="perdida", vehicle_brand=" KIA ", unit_price=90000),
        ])))
        assert [(p["plate_number"], p["city"], p["reason"], p["vehicle_brand"], p["unit_price"])
                for p in body["plates"]] == [
            ("AAA111", "CALI", "DETERIORO", "MAZDA", 180000),
            ("BBB222", "PASTO", "PÉRDIDA", "KIA", 90000),
        ]
        assert body["total"] == 270000

    def test_placa_and_placa_anulada_may_have_no_number(self, admin):
        body = _created(_post(admin, _body(lines=[
            _line(plate_number=None), _line(line_type="placa_anulada", plate_number=" "),
            _line(line_type="placa_anulada", plate_number="AAA111"),
        ])))
        assert [(p["plate_number"], p["is_plate_annulled"]) for p in body["plates"]] == [
            (None, False), (None, True), ("AAA111", True),
        ]

    def test_every_header_and_customer_field_is_saved(self, admin):
        header = {
            "order_date": "2026-01-02", "order_number": "7000", "requested_by": "MARIA LOPEZ",
            "receipt_type": "FACTURA", "receipt_number": "F-1", "payment_method": "EFECTIVO",
            "tracking_number": "G-1", "client_order_number": "PC-1", "delivery_date": "2026-01-05",
            "payment_date": "2026-01-03", "dispatched_by": "ANA", "received_by": "LUIS", "notes": "Urgente",
        }
        customer = {
            "type": "CLIENTE", "document_type": "CÉDULA", "document_number": "1000000001",
            "document_relation": "DUEÑO", "phone": "3001234567", "email": "maria@example.com",
            "address": "CALLE 1", "neighborhood": "CENTRO", "municipality": "CALI",
        }
        body = _created(_post(admin, _body(**header, customer=customer)))
        assert {name: body[name] for name in header} == header
        assert {name: body["customer"][name] for name in customer} == customer

    def test_a_stored_customer_only_gets_what_it_lacks(self, admin, db_conn):
        customer_id = customers_repository.resolve_or_create_customer(
            db_conn, "PEDRO", type="EMPRESA", document_type="NIT", phone="111",
        )
        body = _created(_post(admin, _body(customer={
            "type": "CLIENTE", "document_type": "CÉDULA", "document_number": "900123456", "phone": "999",
        })))
        stored = body["customer"]
        assert stored["id"] == customer_id
        assert (stored["type"], stored["document_type"], stored["document_number"], stored["phone"]) == (
            "EMPRESA", "NIT", "900123456-8", "111",
        )

    def test_lines_with_a_blank_plate_type_are_skipped(self, admin):
        body = _created(_post(admin, _body(lines=[_line(plate_type=""), _line(plate_number="BBB222")])))
        assert [p["plate_number"] for p in body["plates"]] == ["BBB222"]

    def test_the_creation_is_logged(self, admin, caplog):
        with caplog.at_level(logging.INFO):
            _created(_post(admin, _body(order_number="3001")))
        assert any(
            r.message == f"order created: user={TEST_USERNAME} order_number=3001 plates=1" for r in caplog.records
        )

    def test_a_malformed_body_is_invalid_body(self, admin, db_conn):
        _assert_error(api_post(admin, URL, data="nope", content_type="application/json"), 400, "invalid_body")
        _assert_error(_post(admin, [1]), 400, "invalid_body")
        _assert_error(_post(admin, _body(order_date="ayer")), 400, "invalid_body")
        _assert_error(_post(admin, _body(lines=[_line(unit_price="mucho")])), 400, "invalid_body")
        assert _count(db_conn) == 0


class TestConflicts:
    def test_an_order_number_already_used_then_confirmed(self, admin, db_conn):
        first = _created(_post(admin, _body()))
        error = _assert_error(_post(admin, _body(lines=[_line(plate_number="BBB222")])), 409, "order_number_exists")
        assert error["orders"] == [
            {"id": first["id"], "order_number": "3000", "order_date": "2026-01-01", "customer": "PEDRO"},
        ]
        assert _count(db_conn) == 1
        _created(_post(admin, _body(lines=[_line(plate_number="BBB222")], confirm_order_duplicate=True)))
        assert len(_order_ids(db_conn, "3000")) == 2

    def test_a_plate_already_saved_then_confirmed(self, admin, db_conn):
        first = _created(_post(admin, _body()))
        error = _assert_error(_post(admin, _body(order_number="3002")), 409, "duplicate_plates")
        assert error["plates"] == [{"plate_number": "AAA111", "orders": [
            {"id": first["id"], "order_number": "3000", "order_date": "2026-01-01", "customer": "PEDRO"},
        ]}]
        assert _count(db_conn) == 1
        body = _created(_post(admin, _body(order_number="3002", confirm_duplicate=True)))
        assert body["plates"][0]["is_possible_duplicate"] is True

    def test_a_plate_repeated_in_the_submission(self, admin, db_conn):
        error = _assert_error(_post(admin, _body(lines=[_line(), _line()])), 409, "duplicate_plates")
        assert error["plates"] == [{"plate_number": "AAA111", "orders": []}]
        assert _count(db_conn) == 0
        _created(_post(admin, _body(lines=[_line(), _line()], confirm_duplicate=True)))

    def test_replace_fuses_every_order_with_the_number(self, admin, db_conn):
        _order(db_conn, "5003", plates=({"plate_number": "OLD100"},))
        _order(db_conn, "5003", plates=({"plate_number": "OLD999"},))
        body = _created(_post(admin, _body(order_number="5003", lines=[_line(plate_number="NEW100")], replace=True)))
        assert _order_ids(db_conn, "5003") == [body["id"]]
        assert [p["plate_number"] for p in body["plates"]] == ["NEW100"]
        assert _count(db_conn, "plates") == 1

    def test_replace_without_the_customer_document_leaves_the_old_order(self, admin, db_conn):
        old_id = _order(db_conn, "5004", plates=({"plate_number": "OLD400"},))
        resp = _post(admin, _body(order_number="5004", customer={"document_type": "NIT"}, replace=True))
        error = _assert_error(resp, 400, "invalid_fields")
        assert list(error["fields"]) == ["customer.document_number"]
        assert _order_ids(db_conn, "5004") == [old_id]
        assert _count(db_conn, "plates") == 1

    def test_replace_is_refused_over_a_delivered_order(self, admin, db_conn):
        old_id = _order(db_conn, "5005", plates=({"plate_number": "OLD500"},))
        production_repository.insert_delivery(
            db_conn, old_id, received_by_name="ANA", received_by_document=None, signature_key="firma.png",
            user_id=None,
        )
        error = _assert_error(
            _post(admin, _body(order_number="5005", requested_by="CLIENTE NUEVO SAS", replace=True)),
            409, "order_delivered",
        )
        assert error["message"] == "Este pedido ya se entregó con firma; no se puede eliminar."
        assert _order_ids(db_conn, "5005") == [old_id]
        with db_conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM customers WHERE name ILIKE 'CLIENTE NUEVO%'")
            assert cur.fetchone()[0] == 0


class TestDeclarations:
    def test_the_declaration_plates_are_exempt_and_it_is_linked(self, admin, db_conn):
        declaration_id = two_card_declaration(db_conn)
        _order(db_conn, "6000", plates=({"plate_number": "ABC123"},))
        body = _created(_post(admin, _declaration_body(declaration_id)))
        assert _linked_order(db_conn, declaration_id) == body["id"]
        assert body["declarations"] == [{"id": declaration_id, "status": "approved"}]

    def test_an_attended_declaration_is_refused(self, admin, db_conn):
        declaration_id = two_card_declaration(db_conn)
        attending = _created(_post(admin, _declaration_body(declaration_id)))
        error = _assert_error(
            _post(admin, _declaration_body(declaration_id, order_number="7001", confirm_duplicate=True)),
            409, "declaration_unusable",
        )
        assert "ya fue atendida por el pedido 7000" in error["message"]
        assert error["attended_order"] == {"id": attending["id"], "order_number": "7000"}
        assert _order_ids(db_conn, "7001") == []

    def test_a_declaration_attended_by_another_save_meanwhile_is_refused(self, admin, db_conn, monkeypatch):
        declaration_id = two_card_declaration(db_conn)
        other = _order(db_conn, "6500", plates=({"plate_number": "ZZZ999"},))
        check = service.usable_declaration

        def attended_after_the_check(conn, checked_id):
            usable = check(conn, checked_id)
            declarations_repository.set_declaration_production_order(conn, checked_id, other)
            return usable

        monkeypatch.setattr(service, "usable_declaration", attended_after_the_check)
        error = _assert_error(_post(admin, _declaration_body(declaration_id)), 409, "declaration_unusable")
        assert error["attended_order"] == {"id": other, "order_number": "6500"}

    def test_without_the_declaration_its_plates_are_not_exempt(self, admin, db_conn):
        declaration_id = two_card_declaration(db_conn)
        _order(db_conn, "6000", plates=({"plate_number": "ABC123"},))
        _assert_error(_post(admin, _declaration_body(declaration_id, declaration_id=None)), 409, "duplicate_plates")
        _created(_post(admin, _declaration_body(declaration_id, declaration_id=None, confirm_duplicate=True)))
        assert _linked_order(db_conn, declaration_id) is None

    def test_a_declaration_plate_typed_twice_still_blocks(self, admin, db_conn):
        declaration_id = two_card_declaration(db_conn)
        body = _declaration_body(declaration_id, lines=[_line(plate_number="ABC123"), _line(plate_number="ABC123")])
        error = _assert_error(_post(admin, body), 409, "duplicate_plates")
        assert [plate["plate_number"] for plate in error["plates"]] == ["ABC123"]
        assert _linked_order(db_conn, declaration_id) is None

    def test_only_the_other_plates_block_until_confirmed(self, admin, db_conn):
        declaration_id = two_card_declaration(db_conn)
        _order(db_conn, "6000", plates=({"plate_number": "ABC123"}, {"plate_number": "ZZZ999"}))
        body = _declaration_body(declaration_id, lines=[_line(plate_number="ABC123"), _line(plate_number="ZZZ999")])
        error = _assert_error(_post(admin, body), 409, "duplicate_plates")
        assert [plate["plate_number"] for plate in error["plates"]] == ["ZZZ999"]
        assert _linked_order(db_conn, declaration_id) is None
        order = _created(_post(admin, {**body, "confirm_duplicate": True}))
        assert _linked_order(db_conn, declaration_id) == order["id"]

    def test_a_reprinted_plate_is_still_flagged_for_the_review(self, admin, db_conn):
        """The exemption only lifts the block before the save."""
        declaration_id = two_card_declaration(db_conn)
        _order(db_conn, "6000", plates=({"plate_number": "ABC123"},))
        body = _created(_post(admin, _declaration_body(declaration_id)))
        assert [p["plate_number"] for p in body["plates"] if p["is_possible_duplicate"]] == ["ABC123"]

    def test_a_refused_field_leaves_the_declaration_unattended(self, admin, db_conn):
        declaration_id = two_card_declaration(db_conn)
        resp = _post(admin, _declaration_body(declaration_id, customer={"document_type": "NIT"}))
        _assert_error(resp, 400, "invalid_fields")
        assert _linked_order(db_conn, declaration_id) is None

    def test_replace_links_the_replacement(self, admin, db_conn):
        declaration_id = two_card_declaration(db_conn)
        old_id = _order(db_conn, "7000", plates=({"plate_number": "ZZZ999"},))
        body = _created(_post(admin, _declaration_body(declaration_id, replace=True)))
        assert body["id"] != old_id and _order_ids(db_conn, "7000") == [body["id"]]
        assert _linked_order(db_conn, declaration_id) == body["id"]

    def test_a_pending_declaration_is_refused(self, admin, db_conn):
        inp = _input(cards=[_card(plate_number="ABC123", transit_license="LIC-1")])
        declaration_id = decl.submit_declaration(db_conn, inp, today=TODAY).declaration_id
        error = _assert_error(_post(admin, _declaration_body(declaration_id)), 409, "declaration_unusable")
        assert "apruébala" in error["message"] and error["attended_order"] is None
        assert _count(db_conn) == 0

    def test_a_rejected_declaration_is_refused(self, admin, db_conn):
        inp = _input(cards=[_card(plate_number="ABC123", transit_license="LIC-1")])
        declaration_id = decl.submit_declaration(db_conn, inp, today=TODAY).declaration_id
        decl.reject_declaration(db_conn, declaration_id, _reviewer_id(db_conn), "Datos incompletos")
        error = _assert_error(_post(admin, _declaration_body(declaration_id)), 409, "declaration_unusable")
        assert "fue rechazada" in error["message"] and error["attended_order"] is None
        assert _count(db_conn) == 0

    def test_a_loss_without_the_notarized_copy_is_refused(self, admin, db_conn):
        declaration_id = two_card_declaration(db_conn, notarized=False)
        error = _assert_error(_post(admin, _declaration_body(declaration_id)), 409, "declaration_unusable")
        assert "marca la autenticación" in error["message"]
        assert _count(db_conn) == 0

    def test_an_unknown_declaration_is_a_field_error(self, admin, db_conn):
        error = _assert_error(_post(admin, _body(declaration_id=999999)), 400, "invalid_fields")
        assert error["fields"] == {"declaration_id": "La declaración indicada no existe."}
        assert _count(db_conn) == 0

    def test_the_link_is_the_new_order_not_another_with_the_same_number(self, admin, db_conn):
        declaration_id = two_card_declaration(db_conn)
        other = _order(db_conn, "7000", plates=({"plate_number": "ZZZ999"},))
        body = _created(_post(admin, _declaration_body(declaration_id, confirm_order_duplicate=True)))
        assert body["id"] != other
        assert _linked_order(db_conn, declaration_id) == body["id"]

    def test_the_service_links_the_new_order_not_another_with_the_same_number(self, db_conn):
        declaration_id = two_card_declaration(db_conn)
        other = _order(db_conn, "7000", plates=({"plate_number": "ZZZ999"},))
        created = service.create_order(
            db_conn,
            service.OrderDraft(
                order_date="2026-01-01", order_number="7000", requested_by="MARIA LOPEZ", payment_method="EFECTIVO",
                customer=service.DraftCustomer(**DOC),
                lines=[service.DraftLine(line_type="placa", plate_type="CARRO PARTICULAR", plate_number="ABC123",
                                         quantity="2", city="CALI")],
            ),
            created_by=None, declaration_id=declaration_id, confirm_order_duplicate=True,
        )
        assert created.order_id != other
        assert _order_ids(db_conn, "7000") == sorted([other, created.order_id])
        assert _linked_order(db_conn, declaration_id) == created.order_id


class TestFieldErrors:
    @pytest.mark.parametrize(("overrides", "fields"), [
        ({"payment_method": None}, {"payment_method": "Elige una forma de pago."}),
        ({"lines": []}, {"lines": "Agrega al menos una placa."}),
        ({"customer": {}}, {
            "customer.document_type": "Elige el tipo de documento del cliente.",
            "customer.document_number": "Escribe el número de documento del cliente.",
        }),
        ({"customer": {"document_type": "CÉDULA", "document_number": "  "}}, {
            "customer.document_number": "Escribe el número de documento del cliente.",
        }),
        ({"customer": {"document_type": "PASAPORTE", "document_number": "123"}}, {
            "customer.document_type": "Elige el tipo de documento del cliente.",
        }),
        ({"requested_by": "PEDRO123"}, {
            "requested_by": "'Solicitado por' no debería contener números (parece una placa). Revisa ese campo.",
        }),
        ({"order_date": "2999-01-01"}, {"order_date": "La fecha 2999-01-01 es futura. Corrige la fecha."}),
        ({"lines": [_line(line_type="rango", plate_to=None)]}, {
            "lines.0.plate_to": "En 'Rango' tienes que indicar desde y hasta.",
        }),
    ])
    def test_refused_with_its_field(self, admin, db_conn, overrides, fields):
        error = _assert_error(_post(admin, _body(**overrides)), 400, "invalid_fields")
        assert error["fields"] == fields
        assert _count(db_conn) == 0
        assert _count(db_conn, "customers") == 0

    def test_a_line_without_a_city(self, admin, db_conn):
        error = _assert_error(_post(admin, _body(lines=[_line(city=None)])), 400, "invalid_fields")
        assert error["fields"]["lines.0.city"].startswith("Línea 1: elige la ciudad")
        assert _count(db_conn) == 0

    def test_the_line_index_counts_skipped_lines(self, admin, db_conn):
        error = _assert_error(
            _post(admin, _body(lines=[_line(plate_type=""), _line(city="  ")])), 400, "invalid_fields",
        )
        # The key is the position in the body; the message counts saved lines.
        assert list(error["fields"]) == ["lines.1.city"]
        assert error["fields"]["lines.1.city"].startswith("Línea 1: elige la ciudad")

    @pytest.mark.parametrize("line_type", ["placa", "placa_anulada"])
    def test_a_bad_plate_format(self, admin, db_conn, line_type):
        body = _body(lines=[_line(line_type=line_type, plate_number="123456")])
        error = _assert_error(_post(admin, body), 400, "invalid_fields")
        assert list(error["fields"]) == ["lines.0.plate_number"]
        assert _count(db_conn) == 0


class TestAccess:
    def test_without_login(self, client, clean_db):
        _assert_error(_post(client, _body()), 401, "not_authenticated")

    def test_without_orders_capture(self, client, db_conn):
        _custom_role_user(db_conn, ("records.view",))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        _assert_error(_post(client, _body()), 403, "forbidden")
        assert _count(db_conn) == 0

    def test_without_x_requested_with(self, admin, db_conn):
        _assert_error(admin.post(URL, json=_body()), 403, "missing_requested_with")
        assert _count(db_conn) == 0


class TestCustomerFields:
    """Per-type applicability, enforced server-side (a raw request can carry stale values)."""

    FULL = {
        "document_type": "CÉDULA", "document_number": " 1.000.001 ", "document_relation": "DUEÑO", "phone": "300 123 4567",
        "email": "a@b.com", "address": " CALLE 1 ", "neighborhood": "CENTRO", "municipality": "CALI",
    }

    def _fields(self, customer_type):
        return service.customer_fields(service.DraftCustomer(type=customer_type, **self.FULL))

    def test_cliente_keeps_everything(self):
        f = self._fields("CLIENTE")
        assert f["type"] == "CLIENTE"
        assert f["document_relation"] == "DUEÑO"
        assert (f["address"], f["neighborhood"], f["municipality"]) == ("CALLE 1", "CENTRO", "CALI")
        assert f["document_number"] == "1000001"

    def test_gestor_keeps_person_fields_but_drops_document_relation(self):
        f = self._fields("GESTOR")
        assert f["document_relation"] is None
        assert (f["address"], f["neighborhood"], f["municipality"]) == ("CALLE 1", "CENTRO", "CALI")

    @pytest.mark.parametrize("customer_type", ["EMPRESA", "TRÁNSITO", None])
    def test_other_types_drop_stale_relation_and_person_fields(self, customer_type):
        f = self._fields(customer_type)
        assert (f["document_relation"], f["address"], f["neighborhood"], f["municipality"]) == (None,) * 4
        assert (f["document_type"], f["document_number"], f["phone"], f["email"]) == (
            "CÉDULA", "1000001", "3001234567", "a@b.com",
        )

    def test_every_bad_field_is_reported_under_its_own_key(self):
        customer = service.DraftCustomer(
            type="CLIENTE", document_type="CÉDULA", document_number="12", phone="300", email="ana", municipality="PALMRA",
        )
        with pytest.raises(service.OrderValidationError) as error:
            service.customer_fields(customer)
        assert set(error.value.fields) == {
            "customer.document_number", "customer.phone", "customer.email", "customer.municipality",
        }

    def test_blank_person_fields_become_none(self):
        assert service.customer_fields(service.DraftCustomer(type="CLIENTE", address="  "))["address"] is None
