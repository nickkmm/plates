from __future__ import annotations

import pytest

from app.orders import repository as orders_repository
from app.orders import service
from tests.api._helpers import api_login, api_post
from tests.api.test_customer_pedidos_api import _attend, _stored, pedidos  # noqa: F401
from tests.api.test_order_drafts_api import _draft, _notices, _upload
from tests.api.test_orders_api import _order
from tests.api.test_orders_create_api import _body, _count, _created, _declaration_body, _line, _linked_order, _post
from tests.api.test_portal_pedidos_api import people  # noqa: F401
from tests.api.test_production_api import _assert_error, _custom_role_user
from tests.conftest import PUNTO_VENTA_PASSWORD, PUNTO_VENTA_USERNAME, TEST_PASSWORD, TEST_USERNAME
from tests.declaration_fixtures import two_card_declaration
from tests.pdf_fixtures import build_pedido_pdf

SETTINGS = "/api/orders/settings"
DRAFTS = "/api/order-drafts"


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


@pytest.fixture
def flag_on(monkeypatch):
    monkeypatch.setenv("SIIGO_TRANSFERS_ENABLED", "1")


@pytest.fixture
def counter(flag_on, db_conn):
    assert orders_repository.create_order_number_counter(db_conn, 4000)
    db_conn.commit()


def _without_number(**overrides) -> dict:
    body = _body(**overrides)
    del body["order_number"]
    return body


class TestAssignedNumber:
    def test_consecutive_orders_continue_the_counter(self, admin, db_conn, counter):
        first = _created(_post(admin, _without_number()))
        second = _created(_post(admin, _without_number(lines=[_line(plate_number="BBB222")])))
        assert [first["order_number"], second["order_number"]] == ["4001", "4002"]
        assert orders_repository.last_order_number(db_conn) == 4002

    @pytest.mark.parametrize("typed", ["3000", "sin número", None])
    def test_a_typed_number_is_ignored_even_when_used_or_unreadable(self, admin, db_conn, counter, typed):
        _order(db_conn, "3000")
        assert _created(_post(admin, _body(order_number=typed)))["order_number"] == "4001"

    def test_every_line_goes_in_one_order(self, admin, db_conn, counter):
        lines = [_line(), _line(plate_number="BBB222")]
        assert _created(_post(admin, _without_number(lines=lines)))["plate_count"] == 2
        assert _count(db_conn) == 1

    def test_the_log_names_the_assigned_number(self, admin, counter, caplog):
        with caplog.at_level("INFO"):
            _created(_post(admin, _without_number()))
        assert f"order created: user={TEST_USERNAME} order_number=4001 plates=1" in caplog.messages

    def test_without_the_counter_nothing_is_saved(self, admin, db_conn, flag_on):
        error = _assert_error(_post(admin, _without_number()), 409, "order_number_not_configured")
        assert error["message"].startswith("Falta configurar el último número de NT")
        assert _count(db_conn) == 0
        assert _count(db_conn, "customers") == 0

    def test_replace_is_refused(self, admin, db_conn, counter):
        order_id = _order(db_conn, "3000")
        error = _assert_error(_post(admin, _body(replace=True)), 400, "invalid_fields")
        assert error["fields"] == {"replace": service.MSG_REPLACE_WITH_ASSIGNED_NUMBER}
        assert [o.id for o in orders_repository.find_orders_by_number(db_conn, "3000")] == [order_id]
        assert orders_repository.last_order_number(db_conn) == 4000

    @pytest.mark.parametrize("customer", [{}, {"document_type": "CÉDULA", "document_number": "1000000001"}])
    def test_alistamiento_is_refused(self, admin, db_conn, counter, customer):
        body = _without_number(requested_by="Alistamiento", customer=customer)
        error = _assert_error(_post(admin, body), 400, "invalid_fields")
        assert error["fields"] == {"requested_by": service.MSG_ALISTAMIENTO_IS_NO_ORDER}
        assert _count(db_conn, "blank_preparations") == 0
        assert orders_repository.last_order_number(db_conn) == 4000

    def test_a_repeated_plate_still_asks_and_takes_no_number(self, admin, db_conn, counter):
        _created(_post(admin, _without_number()))
        _assert_error(_post(admin, _without_number()), 409, "duplicate_plates")
        assert orders_repository.last_order_number(db_conn) == 4001
        assert _created(_post(admin, _without_number(confirm_duplicate=True)))["order_number"] == "4002"

    def test_the_declaration_is_linked_by_id(self, admin, db_conn, counter):
        declaration_id = two_card_declaration(db_conn)
        body = _created(_post(admin, _declaration_body(declaration_id, order_number=None)))
        assert body["order_number"] == "4001"
        assert _linked_order(db_conn, declaration_id) == body["id"]

    def test_the_customer_pedido_is_linked_by_id(self, client, db_conn, pedidos, counter):  # noqa: F811
        resp = _attend(client, pedidos["to_attend"], order_number=None)
        assert resp.status_code == 201, resp.get_json()
        assert resp.get_json()["order_number"] == "4001"
        assert _stored(db_conn, pedidos["to_attend"])["production_order_id"] == resp.get_json()["id"]


def test_with_the_flag_off_a_missing_number_is_a_field_error(admin, db_conn):
    error = _assert_error(_post(admin, _without_number()), 400, "invalid_fields")
    assert error["fields"] == {"order_number": "Escribe el número del pedido."}
    assert _count(db_conn) == 0


class TestDrafts:
    def test_a_file_keeps_its_number_for_reference(self, admin, db_conn, flag_on):
        _order(db_conn, "9001")
        body = _draft(_upload(admin, build_pedido_pdf()))
        assert body["header"]["order_number"] == "9001"
        assert body["existing_orders"] == []

    def test_a_file_without_a_number_asks_for_none(self, admin, flag_on):
        body = _draft(_upload(admin, build_pedido_pdf(order_number="")))
        assert "order_number" not in dict(_notices(body))

    def test_a_declaration_asks_for_no_number(self, admin, db_conn, flag_on):
        body = _draft(api_post(admin, DRAFTS, json={"declaration_id": two_card_declaration(db_conn)}))
        assert _notices(body) == [("payment_method", "Elige la forma de pago.")]

    def test_a_customer_pedido_asks_for_no_number(self, client, pedidos, flag_on):  # noqa: F811
        body = _draft(api_post(client, DRAFTS, json={"customer_pedido_id": pedidos["to_attend"]}))
        assert "order_number" not in dict(_notices(body))
        assert body["existing_orders"] == []


class TestSettings:
    def test_follows_the_flag(self, admin, monkeypatch):
        response = admin.get(SETTINGS)
        assert response.get_json() == {"assigns_order_number": False}
        assert response.headers["Cache-Control"] == "no-store"
        monkeypatch.setenv("SIIGO_TRANSFERS_ENABLED", "1")
        assert admin.get(SETTINGS).get_json() == {"assigns_order_number": True}

    def test_without_login(self, client, clean_db):
        _assert_error(client.get(SETTINGS), 401, "not_authenticated")

    def test_without_orders_capture(self, client, db_conn):
        _custom_role_user(db_conn, ("records.view",))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        _assert_error(client.get(SETTINGS), 403, "forbidden")
