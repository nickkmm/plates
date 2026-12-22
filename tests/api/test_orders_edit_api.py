"""Integration tests for PUT and DELETE /api/orders/<id> (app/orders/api.py).

The contract under test:
- PUT saves the whole order through app.orders.service.update_order and
  answers 200 with the GET shape: an optional header field left out is
  cleared, a plate missing from the lines is deleted, an existing plate keeps
  its price, a possible duplicate is flagged and never blocks.
- A refused field answers 400 invalid_fields (`lines.<i>.<field>`) and
  writes nothing.
- DELETE removes the order, its plates and its production events, unlinks its
  declaration, and answers 409 order_delivered for a signed delivery, active
  or voided.
- PUT needs orders.capture, DELETE records.delete, both X-Requested-With.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

import logging
from decimal import Decimal

import pytest
from psycopg.rows import tuple_row

from app.customers import repository as customers_repository
from app.declarations import repository as declarations_repository
from app.inventory import repository as inventory_repository
from app.orders import repository as orders_repository
from app.pricing import repository as pricing_repository
from app.production import repository as production_repository
from app.shared.cities import MSG_CITY_UNKNOWN
from app.shared.normalize_fields import MSG_ORDER_NUMBER
from tests.api._helpers import XHR, api_login
from tests.api.test_orders_api import DETAIL_KEYS, _order
from tests.api.test_production_api import _assert_error, _custom_role_user
from tests.conftest import PUNTO_VENTA_PASSWORD, PUNTO_VENTA_USERNAME, TEST_PASSWORD, TEST_USERNAME
from tests.declaration_fixtures import _approved

URL = "/api/orders"
POS_FIELDS = {
    "receipt_type": "RECIBO", "receipt_number": "R-9", "payment_method": "CRÉDITO", "tracking_number": "G-9",
    "client_order_number": "P-9", "delivery_date": "2026-01-15", "payment_date": "2026-01-16",
    "dispatched_by": "CARLOS", "received_by": "SOFIA", "notes": "nota",
}
MSG_NOT_IN_ORDER = "Esta placa no pertenece a esta orden. Recarga la página e intenta de nuevo."
MSG_REPEATED = "Esta placa está repetida. Recarga la página e intenta de nuevo."


def _line(**fields) -> dict:
    return {"plate_type": "CARRO PARTICULAR", "plate_number": "AAA111", "city": "BOGOTA", **fields}


def _body(**overrides) -> dict:
    """A valid edit with no lines; `overrides` replace top-level keys."""
    return {
        "order_date": "2026-01-10", "order_number": "1001", "requested_by": "TRANSITOS SAS", "is_voided": False,
        "lines": [], **overrides,
    }


def _put(client, order_id: int, body):
    return client.put(f"{URL}/{order_id}", json=body, headers=XHR)


def _delete(client, order_id: int):
    return client.delete(f"{URL}/{order_id}", headers=XHR)


def _saved(resp) -> dict:
    assert resp.status_code == 200, resp.get_json()
    assert resp.headers["Cache-Control"] == "no-store"
    return resp.get_json()


def _plates(db_conn, order_id: int) -> list[dict]:
    return orders_repository.order_detail(db_conn, order_id)[1]


def _plate_ids(db_conn, order_id: int) -> list[int]:
    return [plate["id"] for plate in _plates(db_conn, order_id)]


def _count(db_conn, table: str, column: str, order_id: int) -> int:
    with db_conn.cursor(row_factory=tuple_row) as cur:
        cur.execute(f"SELECT count(*) FROM {table} WHERE {column} = %s", (order_id,))
        return cur.fetchone()[0]


def _consumed(db_conn) -> int:
    with db_conn.cursor(row_factory=tuple_row) as cur:
        cur.execute("SELECT consumed FROM inventory_categories WHERE category = 'CARRO PARTICULAR'")
        return cur.fetchone()[0]


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


class TestHeader:
    def test_every_field_is_saved_and_answers_the_get_shape(self, admin, db_conn):
        order_id = _order(db_conn)
        db_conn.commit()
        body = _saved(_put(admin, order_id, _body(
            order_number=" 1002 ", order_date="2026-01-12", requested_by="PEDRO", **POS_FIELDS,
            lines=[_line(id=_plate_ids(db_conn, order_id)[0])],
        )))
        assert set(body) == DETAIL_KEYS
        assert {name: body[name] for name in POS_FIELDS} == POS_FIELDS
        assert (body["id"], body["order_number"], body["order_date"], body["requested_by"]) == (
            order_id, "1002", "2026-01-12", "PEDRO",
        )
        assert admin.get(f"{URL}/{order_id}").get_json() == body

    def test_omitted_or_unrecognized_fields_are_cleared(self, admin, db_conn):
        order_id = _order(db_conn, payment_method="EFECTIVO", notes="vieja", receipt_type="RECIBO")
        db_conn.commit()
        body = _saved(_put(admin, order_id, _body(receipt_type="SERVILLETA")))
        assert (body["payment_method"], body["notes"], body["receipt_type"]) == (None, None, None)

    def test_the_save_is_logged(self, admin, db_conn, caplog):
        order_id = _order(db_conn)
        db_conn.commit()
        with caplog.at_level(logging.INFO):
            _saved(_put(admin, order_id, _body(order_number="1002")))
        assert any(
            r.message == f"record saved: user={TEST_USERNAME} order_id={order_id} order_number=1002"
            for r in caplog.records
        )


class TestCustomer:
    def test_a_new_name_points_the_order_to_a_new_customer(self, admin, db_conn):
        old = customers_repository.resolve_or_create_customer(db_conn, "PEDRO")
        order_id = _order(db_conn, requested_by="PEDRO", customer_id=old)
        db_conn.commit()
        customer = _saved(_put(admin, order_id, _body(requested_by="MARIA NUEVA")))["customer"]
        assert customer["name"] == "MARIA NUEVA"
        assert customer["id"] != old

    def test_an_existing_customer_keeps_its_own_data(self, admin, db_conn):
        customer_id = customers_repository.resolve_or_create_customer(db_conn, "PEDRO", type="EMPRESA", phone="555")
        order_id = _order(db_conn)
        db_conn.commit()
        customer = _saved(_put(admin, order_id, _body(requested_by="PEDRO")))["customer"]
        assert (customer["id"], customer["type"], customer["phone"]) == (customer_id, "EMPRESA", "555")


class TestPlates:
    def test_editing_in_place_clears_the_duplicate_flag(self, admin, db_conn):
        order_id = _order(db_conn, plates=({"plate_number": "ABC123", "is_possible_duplicate": True},))
        db_conn.commit()
        plate_id = _plate_ids(db_conn, order_id)[0]
        plates = _saved(_put(admin, order_id, _body(lines=[_line(
            id=plate_id, plate_number="abc 124", quantity=2, city="cali", reason="perdida", vehicle_brand="FORD",
            is_plate_annulled=True,
        )])))["plates"]
        assert len(plates) == 1
        plate = plates[0]
        assert (plate["id"], plate["plate_number"], plate["quantity"], plate["city"]) == (plate_id, "ABC124", 2, "CALI")
        assert (plate["reason"], plate["vehicle_brand"]) == ("PÉRDIDA", "FORD")
        assert plate["is_plate_annulled"] is True
        assert plate["is_possible_duplicate"] is False

    def test_adds_one_and_removes_one(self, admin, db_conn):
        order_id = _order(db_conn, plates=({"plate_number": "ABC123"}, {"plate_number": "ABC124"}))
        db_conn.commit()
        kept = _plate_ids(db_conn, order_id)[0]
        plates = _saved(_put(admin, order_id, _body(lines=[
            _line(id=kept, plate_number="ABC123"), _line(plate_type=" "), _line(id=None, plate_number="NEW100"),
        ])))["plates"]
        assert [p["plate_number"] for p in plates] == ["ABC123", "NEW100"]
        assert plates[0]["id"] == kept

    def test_no_lines_keeps_the_order_without_plates(self, admin, db_conn):
        order_id = _order(db_conn)
        db_conn.commit()
        body = _saved(_put(admin, order_id, _body()))
        assert (body["id"], body["plates"]) == (order_id, [])

    def test_is_voided_reaches_every_plate(self, admin, db_conn):
        order_id = _order(db_conn)
        db_conn.commit()
        lines = [_line(id=_plate_ids(db_conn, order_id)[0]), _line(plate_number="NEW100")]
        body = _saved(_put(admin, order_id, _body(is_voided=True, lines=lines)))
        assert body["is_voided"] is True
        assert [p["is_voided"] for p in body["plates"]] == [True, True]

    def test_a_new_possible_duplicate_is_flagged_and_saved(self, admin, db_conn):
        _order(db_conn, "900", plates=({"plate_number": "DUP100"},))
        order_id = _order(db_conn, plates=())
        db_conn.commit()
        plates = _saved(_put(admin, order_id, _body(lines=[_line(plate_number="DUP100")])))["plates"]
        assert [(p["plate_number"], p["is_possible_duplicate"]) for p in plates] == [("DUP100", True)]

    def test_the_inventory_is_recalculated(self, admin, db_conn):
        order_id = _order(db_conn, plates=())
        db_conn.commit()
        _saved(_put(admin, order_id, _body(lines=[_line(quantity=15)])))
        assert _consumed(db_conn) == 15

    def test_the_ownership_card_is_linked_and_cleared(self, admin, db_conn):
        owner = customers_repository.resolve_or_create_customer(db_conn, "TITULAR")
        card_id = customers_repository.create_ownership_card(
            db_conn, owner, transit_license="LIC-1", plate_number="CRD123",
        )
        order_id = _order(db_conn)
        db_conn.commit()
        plate_id = _plate_ids(db_conn, order_id)[0]

        def links(*lines: dict) -> list[int | None]:
            return [p["ownership_card_id"] for p in _saved(_put(admin, order_id, _body(lines=list(lines))))["plates"]]

        assert links(_line(id=plate_id, plate_number="CRD123")) == [card_id]
        assert links(_line(id=plate_id, plate_number="OTR456")) == [None]
        assert links(_line(id=plate_id, plate_number="OTR456"), _line(plate_number="CRD123")) == [None, card_id]


class TestPrices:
    @pytest.fixture(autouse=True)
    def _tariffs(self, db_conn):
        pricing_repository.set_price(db_conn, "CARRO PARTICULAR", Decimal("80000"), "admin")
        pricing_repository.set_price(db_conn, "MOTO PARTICULAR", Decimal("50000"), "admin")
        db_conn.commit()

    def test_an_existing_plate_ignores_the_price_sent(self, admin, db_conn):
        order_id = _order(db_conn, plates=({"plate_number": "ABC123", "unit_price": Decimal("70000")},))
        db_conn.commit()
        line = _line(id=_plate_ids(db_conn, order_id)[0], unit_price=1)
        assert _saved(_put(admin, order_id, _body(lines=[line])))["plates"][0]["unit_price"] == 70000

    def test_a_type_change_takes_the_current_tariff(self, admin, db_conn):
        order_id = _order(db_conn, plates=({"plate_number": "ABC123", "unit_price": Decimal("70000")},))
        db_conn.commit()
        line = _line(id=_plate_ids(db_conn, order_id)[0], plate_type="MOTO PARTICULAR", plate_number="KWD91G",
                     unit_price=1)
        assert _saved(_put(admin, order_id, _body(lines=[line])))["plates"][0]["unit_price"] == 50000

    def test_a_new_line_keeps_its_price_or_takes_the_tariff(self, admin, db_conn):
        order_id = _order(db_conn, plates=())
        db_conn.commit()
        lines = [_line(unit_price=65000), _line(plate_number="AAA112"), _line(plate_number="AAA113", unit_price=0)]
        plates = _saved(_put(admin, order_id, _body(lines=lines)))["plates"]
        assert [p["unit_price"] for p in plates] == [65000, 80000, 0]

    def test_a_reposicion_batch_gets_its_real_numbers(self, admin, db_conn):
        order_id = _order(db_conn, plates=(
            {"is_batch_replacement": True, "quantity": 3, "unit_price": Decimal("70000")},
        ))
        db_conn.commit()
        batch_id = _plate_ids(db_conn, order_id)[0]
        plates = _saved(_put(admin, order_id, _body(lines=[
            _line(id=batch_id, plate_number="REP101", quantity=1),
            _line(plate_number="REP102", unit_price=60000),
            _line(plate_number="REP103"),
        ])))["plates"]
        assert [(p["plate_number"], p["quantity"], p["is_batch_replacement"], p["unit_price"]) for p in plates] == [
            ("REP101", 1, False, 70000), ("REP102", 1, False, 60000), ("REP103", 1, False, 80000),
        ]
        assert plates[0]["id"] == batch_id


class TestRefusals:
    @pytest.mark.parametrize(("overrides", "line", "field", "message"), [
        ({"order_date": "2999-01-01"}, {}, "order_date", "La fecha 2999-01-01 es futura. Corrige la fecha."),
        ({"requested_by": "PEDRO123"}, {}, "requested_by",
         "'Solicitado por' no debería contener números (parece una placa). Revisa ese campo."),
        ({"order_number": "PEDIDO"}, {}, "order_number", MSG_ORDER_NUMBER),
        ({"order_number": "1001-1002"}, {}, "order_number", MSG_ORDER_NUMBER),
        ({}, {"city": "PALMRA"}, "lines.1.city", MSG_CITY_UNKNOWN),
        ({}, {"plate_number": "123456"}, "lines.1.plate_number", None),
        ({}, {"plate_to": "123456"}, "lines.1.plate_to", None),
        ({}, {"plate_type": " "}, "lines.1.plate_type", "Elige el tipo de placa."),
    ])
    def test_a_refused_field_saves_nothing(self, admin, db_conn, overrides, line, field, message):
        order_id = _order(db_conn)
        db_conn.commit()
        before = orders_repository.order_detail(db_conn, order_id)
        # The skipped blank line still counts in the index.
        lines = [_line(plate_type=""), _line(id=_plate_ids(db_conn, order_id)[0], **line)]
        resp = _put(admin, order_id, _body(**{"order_number": "777", "lines": lines, **overrides}))
        fields = _assert_error(resp, 400, "invalid_fields")["fields"]
        assert list(fields) == [field]
        if message is not None:
            assert fields[field] == message
        assert orders_repository.order_detail(db_conn, order_id) == before

    def test_a_plate_of_another_order(self, admin, db_conn):
        order_id = _order(db_conn)
        other_id = _order(db_conn, "900", plates=({"plate_number": "OTH100"},))
        db_conn.commit()
        before = [orders_repository.order_detail(db_conn, i) for i in (order_id, other_id)]
        lines = [_line(id=_plate_ids(db_conn, order_id)[0]), _line(id=_plate_ids(db_conn, other_id)[0])]
        resp = _put(admin, order_id, _body(order_number="777", lines=lines))
        assert _assert_error(resp, 400, "invalid_fields")["fields"] == {"lines.1.id": MSG_NOT_IN_ORDER}
        assert [orders_repository.order_detail(db_conn, i) for i in (order_id, other_id)] == before

    def test_a_repeated_plate_id(self, admin, db_conn):
        order_id = _order(db_conn)
        db_conn.commit()
        before = orders_repository.order_detail(db_conn, order_id)
        plate_id = _plate_ids(db_conn, order_id)[0]
        lines = [_line(id=plate_id), _line(id=plate_id, plate_number="AAA112")]
        resp = _put(admin, order_id, _body(order_number="777", lines=lines))
        assert _assert_error(resp, 400, "invalid_fields")["fields"] == {"lines.1.id": MSG_REPEATED}
        assert orders_repository.order_detail(db_conn, order_id) == before

    def test_a_malformed_body(self, admin, db_conn):
        order_id = _order(db_conn)
        db_conn.commit()
        before = orders_repository.order_detail(db_conn, order_id)
        without_voided = _body()
        del without_voided["is_voided"]
        for body in (
            [1], without_voided, _body(order_date="ayer"), _body(lines=[_line(quantity=-1)]),
            _body(lines=[_line(unit_price=-1)]),
        ):
            _assert_error(_put(admin, order_id, body), 400, "invalid_body")
        resp = admin.put(f"{URL}/{order_id}", data="nope", content_type="application/json", headers=XHR)
        _assert_error(resp, 400, "invalid_body")
        assert orders_repository.order_detail(db_conn, order_id) == before


class TestDelete:
    def test_the_order_its_plates_and_its_events_are_gone(self, admin, db_conn):
        order_id = _order(db_conn)
        db_conn.commit()
        assert production_repository.set_production_status(
            db_conn, order_id, from_status="pending", to_status="in_progress", user_id=None,
        )
        db_conn.commit()
        assert _count(db_conn, "production_order_events", "order_id", order_id) == 1
        resp = _delete(admin, order_id)
        assert (resp.status_code, resp.data) == (204, b"")
        assert resp.headers["Cache-Control"] == "no-store"
        assert _count(db_conn, "production_orders", "id", order_id) == 0
        assert _count(db_conn, "plates", "order_id", order_id) == 0
        assert _count(db_conn, "production_order_events", "order_id", order_id) == 0

    def test_a_linked_declaration_is_kept_and_unlinked(self, admin, db_conn):
        declaration_id = _approved(db_conn)
        order_id = _order(db_conn)
        declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
        db_conn.commit()
        assert _delete(admin, order_id).status_code == 204
        declaration = declarations_repository.get_declaration(db_conn, declaration_id)
        assert declaration is not None
        assert declaration.production_order_id is None

    def test_the_inventory_still_counts_the_other_orders(self, admin, db_conn):
        _order(db_conn, "900", plates=({"plate_number": "KEP100", "quantity": 3},))
        order_id = _order(db_conn, plates=({"plate_number": "DEL100", "quantity": 8},))
        inventory_repository.recalc_inventory(db_conn)
        db_conn.commit()
        assert _consumed(db_conn) == 11
        assert _delete(admin, order_id).status_code == 204
        assert _consumed(db_conn) == 3

    @pytest.mark.parametrize("voided", [False, True])
    def test_a_signed_delivery_is_refused(self, admin, db_conn, voided):
        order_id = _order(db_conn)
        production_repository.insert_delivery(
            db_conn, order_id, received_by_name="ANA", received_by_document=None, signature_key="firma.png",
            user_id=None,
        )
        if voided:
            production_repository.void_active_delivery(db_conn, order_id, user_id=None)
        db_conn.commit()
        error = _assert_error(_delete(admin, order_id), 409, "order_delivered")
        assert error["message"] == "Este pedido ya se entregó con firma; no se puede eliminar."
        assert _count(db_conn, "production_orders", "id", order_id) == 1
        assert _count(db_conn, "plates", "order_id", order_id) == 1


class TestAccess:
    def _call(self, client, method: str, order_id: int, **kwargs):
        body = {"json": _body()} if method == "put" else {}
        return client.open(f"{URL}/{order_id}", method=method.upper(), **body, **kwargs)

    @pytest.mark.parametrize("method", ["put", "delete"])
    def test_without_login(self, client, clean_db, method):
        _assert_error(self._call(client, method, 1, headers=XHR), 401, "not_authenticated")

    @pytest.mark.parametrize(("method", "held"), [
        ("put", ("records.view", "records.delete")), ("delete", ("records.view", "orders.capture")),
    ])
    def test_without_the_permission(self, client, db_conn, method, held):
        order_id = _order(db_conn)
        _custom_role_user(db_conn, held)
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        _assert_error(self._call(client, method, order_id, headers=XHR), 403, "forbidden")
        assert _count(db_conn, "plates", "order_id", order_id) == 1

    @pytest.mark.parametrize(("method", "held", "status"), [
        ("put", "orders.capture", 200), ("delete", "records.delete", 204),
    ])
    def test_its_permission_alone_is_enough(self, client, db_conn, method, held, status):
        order_id = _order(db_conn)
        _custom_role_user(db_conn, (held,))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        assert self._call(client, method, order_id, headers=XHR).status_code == status

    @pytest.mark.parametrize("method", ["put", "delete"])
    def test_without_x_requested_with(self, admin, db_conn, method):
        order_id = _order(db_conn)
        db_conn.commit()
        _assert_error(self._call(admin, method, order_id), 403, "missing_requested_with")
        assert _count(db_conn, "plates", "order_id", order_id) == 1

    @pytest.mark.parametrize("method", ["put", "delete"])
    def test_an_unknown_order(self, admin, method):
        _assert_error(self._call(admin, method, 999999, headers=XHR), 404, "not_found")

    def test_an_unknown_order_comes_before_the_fields(self, admin):
        _assert_error(_put(admin, 999999, _body(order_date="2999-01-01")), 404, "not_found")
