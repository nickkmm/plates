"""Integration tests for the JSON inventory API (app/inventory/api.py).

The contract under test:
- GET /api/inventory answers the stock of each material (inventory_view as
  is), the ORNAMENTAL plates made, the categories an Alistamiento may take
  and the 20 newest Alistamientos, newest first.
- POST /api/blank-preparations records one Alistamiento through
  app/inventory/service.py and recalculates the stock.
- Both need inventory.manage; POST also needs X-Requested-With.
- Every answer is JSON with Cache-Control: no-store.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

from datetime import date, datetime

import pytest
from psycopg.rows import tuple_row

from app.inventory import repository as inventory_repository
from app.orders import repository as orders_repository
from app.shared.normalize import INVENTORY_CATEGORIES
from tests.api._helpers import XHR, api_login
from tests.conftest import (
    PRODUCCION_PASSWORD,
    PRODUCCION_USERNAME,
    PUNTO_VENTA_PASSWORD,
    PUNTO_VENTA_USERNAME,
    TEST_PASSWORD,
    TEST_USERNAME,
)
from tests.core.db._helpers import _insert_order, make_row

INVENTORY_URL = "/api/inventory"
CREATE_URL = "/api/blank-preparations"
MATERIAL_KEYS = {"category", "prepared", "consumed", "available", "wasted"}
PREPARATION_KEYS = {"id", "prep_date", "category", "quantity", "prepared_by", "created_at"}
VALID = {"category": "MOTO PARTICULAR", "quantity": 250, "prep_date": "2026-01-01", "prepared_by": "GILMER"}


def _post(client, body, headers=XHR):
    return client.post(CREATE_URL, json=body, headers=headers)


def _assert_error(resp, status: int, code: str) -> dict:
    assert resp.status_code == status
    assert resp.content_type == "application/json"
    assert resp.headers["Cache-Control"] == "no-store"
    error = resp.get_json()["error"]
    assert error["code"] == code
    assert error["message"]
    return error


def _stored(db_conn) -> list[tuple]:
    with db_conn.cursor(row_factory=tuple_row) as cur:
        cur.execute("SELECT prep_date, category, quantity, prepared_by FROM blank_preparations ORDER BY id")
        return cur.fetchall()


def _prepared(db_conn, category: str) -> int:
    with db_conn.cursor(row_factory=tuple_row) as cur:
        cur.execute("SELECT prepared FROM inventory_categories WHERE category = %s", (category,))
        row = cur.fetchone()
        assert row is not None
        return row[0]


def _prepare(db_conn, category: str, quantity: int, prepared_by: str | None = None) -> None:
    inventory_repository.insert_blank_preparation(
        db_conn, prep_date=date(2026, 1, 1), category=category, quantity=quantity, prepared_by=prepared_by,
    )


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


class TestInventory:
    def test_an_empty_database_answers_the_three_materials_at_zero(self, admin):
        resp = admin.get(INVENTORY_URL)
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert set(body) == {"items", "ornamental_count", "categories", "recent_blank_preparations"}
        assert [item["category"] for item in body["items"]] == sorted(INVENTORY_CATEGORIES)
        for item in body["items"]:
            assert set(item) == MATERIAL_KEYS
            assert (item["prepared"], item["consumed"], item["available"], item["wasted"]) == (0, 0, 0, 0)
        assert body["ornamental_count"] == 0
        assert body["categories"] == list(INVENTORY_CATEGORIES)
        assert body["recent_blank_preparations"] == []

    def test_stock_comes_from_the_preparations_and_the_plates(self, admin, db_conn):
        _prepare(db_conn, "CARRO PARTICULAR", 100)
        order_id = _insert_order(db_conn, order_number="1", order_date=date(2026, 1, 1), requested_by="PEDRO")
        for row in (
            make_row(plate_type="CARRO PARTICULAR", quantity=30),
            make_row(plate_type="CARRO PARTICULAR", quantity=4, is_plate_annulled=True),
            make_row(plate_type="MOTO PARTICULAR", quantity=6),
            make_row(plate_type="ORNAMENTAL", quantity=3),
        ):
            orders_repository.insert_plate(db_conn, order_id=order_id, row=row, is_possible_duplicate=False)
        inventory_repository.recalc_inventory(db_conn)
        db_conn.commit()

        body = admin.get(INVENTORY_URL).get_json()
        items = {item["category"]: item for item in body["items"]}
        assert items["CARRO PARTICULAR"] == {
            "category": "CARRO PARTICULAR", "prepared": 100, "consumed": 34, "available": 66, "wasted": 4,
        }
        # No Alistamiento for motos yet: the stock goes negative.
        assert items["MOTO PARTICULAR"] == {
            "category": "MOTO PARTICULAR", "prepared": 0, "consumed": 6, "available": -6, "wasted": 0,
        }
        assert body["ornamental_count"] == 3

    def test_recent_preparations_are_newest_first(self, admin, db_conn):
        _prepare(db_conn, "CARRO PARTICULAR", 10, "ANA")
        _prepare(db_conn, "PÚBLICO", 20)
        _prepare(db_conn, "MOTO PARTICULAR", 30)
        # The last one inserted was created earliest: created_at wins over id.
        with db_conn.cursor() as cur:
            cur.execute(
                "UPDATE blank_preparations SET created_at = created_at - interval '1 day' WHERE quantity = 30"
            )
        db_conn.commit()

        recent = admin.get(INVENTORY_URL).get_json()["recent_blank_preparations"]
        assert [row["quantity"] for row in recent] == [20, 10, 30]
        first = recent[1]
        assert set(first) == PREPARATION_KEYS
        assert first["category"] == "CARRO PARTICULAR"
        assert first["prep_date"] == "2026-01-01"
        assert first["prepared_by"] == "ANA"
        assert datetime.fromisoformat(first["created_at"])
        assert recent[0]["prepared_by"] is None

    def test_recent_preparations_stop_at_twenty(self, admin, db_conn):
        for quantity in range(1, 23):
            _prepare(db_conn, "CARRO PARTICULAR", quantity)
        db_conn.commit()

        recent = admin.get(INVENTORY_URL).get_json()["recent_blank_preparations"]
        assert [row["quantity"] for row in recent] == list(range(22, 2, -1))

    def test_production_is_403(self, production):
        _assert_error(production.get(INVENTORY_URL), 403, "forbidden")

    def test_point_of_sale_is_403(self, point_of_sale):
        _assert_error(point_of_sale.get(INVENTORY_URL), 403, "forbidden")

    def test_no_token_is_401(self, client, clean_db):
        _assert_error(client.get(INVENTORY_URL), 401, "not_authenticated")


class TestCreate:
    def test_records_the_preparation_and_recalculates_the_stock(self, admin, db_conn):
        resp = _post(admin, VALID)
        assert resp.status_code == 201
        assert resp.headers["Cache-Control"] == "no-store"
        row = resp.get_json()
        assert set(row) == PREPARATION_KEYS
        assert isinstance(row["id"], int)
        assert row["prep_date"] == "2026-01-01"
        assert row["category"] == "MOTO PARTICULAR"
        assert row["quantity"] == 250
        assert row["prepared_by"] == "GILMER"
        assert datetime.fromisoformat(row["created_at"])

        assert _stored(db_conn) == [(date(2026, 1, 1), "MOTO PARTICULAR", 250, "GILMER")]
        assert _prepared(db_conn, "MOTO PARTICULAR") == 250
        body = admin.get(INVENTORY_URL).get_json()
        assert [r["id"] for r in body["recent_blank_preparations"]] == [row["id"]]

    def test_a_second_preparation_adds_to_the_prepared_total(self, admin, db_conn):
        assert _post(admin, VALID).status_code == 201
        assert _post(admin, {"category": "MOTO PARTICULAR", "quantity": 50}).status_code == 201
        assert _prepared(db_conn, "MOTO PARTICULAR") == 300

    @pytest.mark.parametrize(
        "extra",
        [
            {},
            {"prep_date": None, "prepared_by": None},
            {"prep_date": "", "prepared_by": ""},
            {"prep_date": "  ", "prepared_by": "   "},
        ],
    )
    def test_a_blank_date_and_name_are_stored_as_null(self, admin, db_conn, extra):
        resp = _post(admin, {"category": "PÚBLICO", "quantity": 5, **extra})
        assert resp.status_code == 201
        row = resp.get_json()
        assert row["prep_date"] is None
        assert row["prepared_by"] is None
        assert _stored(db_conn) == [(None, "PÚBLICO", 5, None)]

    def test_the_name_is_stripped(self, admin, db_conn):
        resp = _post(admin, {**VALID, "prepared_by": "  GILMER  "})
        assert resp.get_json()["prepared_by"] == "GILMER"

    @pytest.mark.parametrize(
        ("change", "fields"),
        [
            ({"category": None}, {"category": "Elige la categoría."}),
            ({"category": ""}, {"category": "Elige la categoría."}),
            ({"category": "  "}, {"category": "Elige la categoría."}),
            ({"category": "ORNAMENTAL"}, {"category": "Elige una categoría de la lista."}),
            ({"category": "moto particular"}, {"category": "Elige una categoría de la lista."}),
            ({"category": 1}, {"category": "Elige una categoría de la lista."}),
            ({"quantity": None}, {"quantity": "Escribe la cantidad."}),
            ({"quantity": "250"}, {"quantity": "La cantidad tiene que ser un número entero."}),
            ({"quantity": 2.5}, {"quantity": "La cantidad tiene que ser un número entero."}),
            ({"quantity": True}, {"quantity": "La cantidad tiene que ser un número entero."}),
            ({"quantity": 0}, {"quantity": "La cantidad tiene que ser mayor que cero."}),
            ({"quantity": -3}, {"quantity": "La cantidad tiene que ser mayor que cero."}),
            ({"quantity": 100_001}, {"quantity": "La cantidad es demasiado alta."}),
            ({"prep_date": "2026-02-30"}, {"prep_date": "Escribe una fecha válida."}),
            ({"prep_date": "01/01/2026"}, {"prep_date": "Escribe una fecha válida."}),
            ({"prep_date": "20260101"}, {"prep_date": "Escribe una fecha válida."}),
            ({"prep_date": 20260101}, {"prep_date": "Escribe una fecha válida."}),
            ({"prepared_by": "x" * 101}, {"prepared_by": "El nombre es demasiado largo."}),
            (
                {"category": "", "quantity": 0, "prep_date": "ayer", "prepared_by": "x" * 101},
                {
                    "category": "Elige la categoría.",
                    "quantity": "La cantidad tiene que ser mayor que cero.",
                    "prep_date": "Escribe una fecha válida.",
                    "prepared_by": "El nombre es demasiado largo.",
                },
            ),
        ],
    )
    def test_a_bad_field_is_400_invalid_fields(self, admin, db_conn, change, fields):
        error = _assert_error(_post(admin, {**VALID, **change}), 400, "invalid_fields")
        assert error["fields"] == fields
        assert _stored(db_conn) == []

    def test_missing_category_and_quantity_are_both_reported(self, admin, db_conn):
        error = _assert_error(_post(admin, {}), 400, "invalid_fields")
        assert error["fields"] == {"category": "Elige la categoría.", "quantity": "Escribe la cantidad."}

    def test_the_largest_quantity_and_a_100_character_name_are_valid(self, admin):
        resp = _post(admin, {**VALID, "quantity": 100_000, "prepared_by": "x" * 100})
        assert resp.status_code == 201

    @pytest.mark.parametrize(
        "body", [[VALID], "VALID", 250, {**VALID, "id": 1}, {**VALID, "prepared_by": 5}],
    )
    def test_a_body_that_is_not_the_object_is_400_invalid_body(self, admin, db_conn, body):
        _assert_error(_post(admin, body), 400, "invalid_body")
        assert _stored(db_conn) == []

    def test_production_is_403(self, production, db_conn):
        _assert_error(_post(production, VALID), 403, "forbidden")
        assert _stored(db_conn) == []

    def test_without_x_requested_with_is_403(self, admin, db_conn):
        _assert_error(_post(admin, VALID, headers={}), 403, "missing_requested_with")
        assert _stored(db_conn) == []

    def test_no_token_is_401(self, client, db_conn):
        _assert_error(_post(client, VALID), 401, "not_authenticated")
        assert _stored(db_conn) == []
