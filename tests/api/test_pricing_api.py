"""Integration tests for the JSON pricing API (app/pricing/api.py).

The contract under test:
- GET /api/plate-type-prices lists one item per PLATE_TYPES entry, in that
  order, with a null price for a type that has none ("sin tarifa").
- PUT /api/plate-type-prices/<plate_type> sets one type's price, in whole
  pesos greater than zero, through app/pricing/service.py.
- Reading needs pricing.manage or orders.capture; PUT needs pricing.manage
  and X-Requested-With.
- Every answer is JSON with Cache-Control: no-store.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

import pytest

from app.pricing import repository as pricing_repository
from app.shared.normalize import PLATE_TYPES
from tests.api._helpers import XHR, api_login
from tests.conftest import (
    PRODUCCION_PASSWORD,
    PRODUCCION_USERNAME,
    PUNTO_VENTA_PASSWORD,
    PUNTO_VENTA_USERNAME,
    TEST_PASSWORD,
    TEST_USERNAME,
)

LIST_URL = "/api/plate-type-prices"
CARRO_URL = f"{LIST_URL}/CARRO%20PARTICULAR"
ITEM_KEYS = {"plate_type", "unit_price", "updated_at", "updated_by"}


def _put(client, body, url=CARRO_URL, headers=XHR):
    return client.put(url, json=body, headers=headers)


def _assert_error(resp, status: int, code: str) -> dict:
    assert resp.status_code == status
    assert resp.content_type == "application/json"
    assert resp.headers["Cache-Control"] == "no-store"
    error = resp.get_json()["error"]
    assert error["code"] == code
    assert error["message"]
    return error


def _stored(db_conn, plate_type: str = "CARRO PARTICULAR") -> Decimal | None:
    return pricing_repository.current_prices(db_conn).get(plate_type)


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


@pytest.fixture
def production(client, clean_db):
    assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200
    return client


@pytest.fixture
def point_of_sale(client, clean_db):
    assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
    return client


class TestList:
    def test_lists_every_plate_type_in_order_with_nulls_on_an_empty_table(self, admin):
        resp = admin.get(LIST_URL)
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        items = resp.get_json()["items"]
        assert [item["plate_type"] for item in items] == list(PLATE_TYPES)
        assert len(items) == 7
        for item in items:
            assert set(item) == ITEM_KEYS
            assert item["unit_price"] is None
            assert item["updated_at"] is None
            assert item["updated_by"] is None

    def test_a_set_price_is_whole_pesos_with_its_author(self, admin, db_conn):
        pricing_repository.set_price(db_conn, "MOTO PARTICULAR", Decimal("90000.50"), "otro")
        db_conn.commit()
        items = {item["plate_type"]: item for item in admin.get(LIST_URL).get_json()["items"]}
        moto = items["MOTO PARTICULAR"]
        assert moto["unit_price"] == 90001  # half up
        assert moto["updated_by"] == "otro"
        assert moto["updated_at"]
        assert items["CARRO PARTICULAR"]["unit_price"] is None

    def test_point_of_sale_may_read(self, point_of_sale):
        assert point_of_sale.get(LIST_URL).status_code == 200

    def test_production_is_403(self, production):
        _assert_error(production.get(LIST_URL), 403, "forbidden")

    def test_no_token_is_401(self, client, clean_db):
        _assert_error(client.get(LIST_URL), 401, "not_authenticated")


class TestUpdate:
    def test_sets_the_price(self, admin, db_conn):
        resp = _put(admin, {"unit_price": 95000})
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        item = resp.get_json()
        assert set(item) == ITEM_KEYS
        assert item["plate_type"] == "CARRO PARTICULAR"
        assert item["unit_price"] == 95000
        assert item["updated_by"] == TEST_USERNAME
        assert item["updated_at"]
        assert _stored(db_conn) == Decimal("95000")

        items = {i["plate_type"]: i for i in admin.get(LIST_URL).get_json()["items"]}
        assert items["CARRO PARTICULAR"]["unit_price"] == 95000

    def test_a_second_put_moves_updated_at_forward(self, admin, db_conn):
        assert _put(admin, {"unit_price": 95000}).status_code == 200
        # Back-date the first edit, so the second one is surely later.
        with db_conn.cursor() as cur:
            cur.execute("UPDATE plate_type_prices SET updated_at = updated_at - interval '1 hour'")
        db_conn.commit()
        items = {i["plate_type"]: i for i in admin.get(LIST_URL).get_json()["items"]}
        earlier = datetime.fromisoformat(items["CARRO PARTICULAR"]["updated_at"])

        second = _put(admin, {"unit_price": 98000}).get_json()
        assert second["unit_price"] == 98000
        assert datetime.fromisoformat(second["updated_at"]) > earlier
        assert _stored(db_conn) == Decimal("98000")

    @pytest.mark.parametrize(
        ("body", "message"),
        [
            ({"unit_price": ""}, "El precio no puede estar vacío."),
            ({"unit_price": "  "}, "El precio no puede estar vacío."),
            ({"unit_price": None}, "El precio no puede estar vacío."),
            ({}, "El precio no puede estar vacío."),
            ({"unit_price": "abc"}, "'abc' no es un precio válido."),
            ({"unit_price": "95000"}, "'95000' no es un precio válido."),
            ({"unit_price": 1.5}, "'1.5' no es un precio válido."),
            ({"unit_price": True}, "'true' no es un precio válido."),
            ({"unit_price": 0}, "El precio tiene que ser mayor que cero."),
            ({"unit_price": -5000}, "El precio tiene que ser mayor que cero."),
            ({"unit_price": 10_000_000_000}, "El precio es demasiado alto."),
        ],
    )
    def test_a_bad_price_is_400_invalid_fields(self, admin, db_conn, body, message):
        error = _assert_error(_put(admin, body), 400, "invalid_fields")
        assert error["fields"] == {"unit_price": message}
        assert _stored(db_conn) is None

    @pytest.mark.parametrize("body", [[95000], "95000", 95000, {"unit_price": 95000, "plate_type": "REMOLQUE"}])
    def test_a_body_that_is_not_the_object_is_400_invalid_body(self, admin, db_conn, body):
        _assert_error(_put(admin, body), 400, "invalid_body")
        assert _stored(db_conn) is None

    def test_unknown_plate_type_is_404(self, admin, db_conn):
        _assert_error(_put(admin, {"unit_price": 95000}, url=f"{LIST_URL}/AVION"), 404, "not_found")
        assert pricing_repository.current_prices(db_conn) == {}

    def test_production_is_403(self, production, db_conn):
        _assert_error(_put(production, {"unit_price": 95000}), 403, "forbidden")
        assert _stored(db_conn) is None

    def test_point_of_sale_is_403(self, point_of_sale, db_conn):
        _assert_error(_put(point_of_sale, {"unit_price": 95000}), 403, "forbidden")
        assert _stored(db_conn) is None

    def test_without_x_requested_with_is_403(self, admin, db_conn):
        _assert_error(_put(admin, {"unit_price": 95000}, headers={}), 403, "missing_requested_with")
        assert _stored(db_conn) is None

    def test_no_token_is_401(self, client, db_conn):
        _assert_error(_put(client, {"unit_price": 95000}), 401, "not_authenticated")
        assert _stored(db_conn) is None
