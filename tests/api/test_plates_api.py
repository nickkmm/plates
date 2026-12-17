"""Integration tests for /api/plates (app/orders/plates_api.py), the JSON API of
the duplicates review.

The contract under test:
- GET ?possible_duplicate=true lists the flagged plates with their order and
  every other non-voided plate with the same number; any other filter is a 400.
- PATCH edits some fields (clearing the flag, with the price, ownership card
  and inventory rules of /review/update) or only sets or clears the flag.
- DELETE removes the plate and clears the flag of a single flagged survivor.
- All three need duplicates.review, the PATCH and DELETE X-Requested-With; a
  refused request writes nothing.
- The Jinja /review keeps its rules over the same service functions.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal

import pytest

from app.customers import repository as customers_repository
from app.inventory import repository as inventory_repository
from app.orders.service import MSG_PLATE_TYPE_REQUIRED
from app.pricing import repository as pricing_repository
from tests.api._helpers import XHR, api_login
from tests.api.test_orders_api import _order
from tests.api.test_production_api import _assert_error, _custom_role_user
from tests.conftest import PUNTO_VENTA_PASSWORD, PUNTO_VENTA_USERNAME, TEST_PASSWORD, TEST_USERNAME

URL = "/api/plates"
FLAGGED = {"possible_duplicate": "true"}
PLATE_KEYS = {
    "id", "plate_type", "plate_number", "plate_to", "quantity", "city", "reason", "vehicle_brand", "is_voided",
    "is_plate_annulled", "is_batch_replacement", "is_possible_duplicate", "order",
}


def _url(plate_id: int) -> str:
    return f"{URL}/{plate_id}"


def _patch(client, plate_id: int, body):
    return client.patch(_url(plate_id), json=body, headers=XHR)


def _delete(client, plate_id: int):
    return client.delete(_url(plate_id), headers=XHR)


def _items(client) -> list[dict]:
    resp = client.get(URL, query_string=FLAGGED)
    assert resp.status_code == 200, resp.get_json()
    assert resp.headers["Cache-Control"] == "no-store"
    return resp.get_json()["items"]


def _saved(resp) -> dict:
    assert resp.status_code == 200, resp.get_json()
    assert resp.headers["Cache-Control"] == "no-store"
    return resp.get_json()


def _plate(db_conn, number: str = "1001", *, order: dict | None = None, **fields) -> int:
    """A plate alone in a new order (flagged unless told otherwise); its id."""
    order_id = _order(
        db_conn, number, plates=({"plate_number": "ABC123", "is_possible_duplicate": True, **fields},),
        **(order or {}),
    )
    inventory_repository.recalc_inventory(db_conn)
    db_conn.commit()
    with db_conn.cursor() as cur:
        cur.execute("SELECT id FROM plates WHERE order_id = %s", (order_id,))
        return cur.fetchone()["id"]


def _row(db_conn, plate_id: int) -> dict | None:
    """Every column of the plate, None when it is gone."""
    with db_conn.cursor() as cur:
        cur.execute("SELECT * FROM plates WHERE id = %s", (plate_id,))
        return cur.fetchone()


def _consumed(db_conn) -> int:
    with db_conn.cursor() as cur:
        cur.execute("SELECT consumed FROM inventory_categories WHERE category = 'CARRO PARTICULAR'")
        return cur.fetchone()["consumed"]


def _set_consumed(db_conn, value: int) -> None:
    """A wrong stock, to see whether a request recalculates it."""
    with db_conn.cursor() as cur:
        cur.execute("UPDATE inventory_categories SET consumed = %s WHERE category = 'CARRO PARTICULAR'", (value,))
    db_conn.commit()


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


class TestList:
    def test_flagged_plate_with_its_order_and_the_plate_it_collides_with(self, admin, db_conn):
        old = _plate(
            db_conn, "900", is_possible_duplicate=False, quantity=2, city="CALI",
            order={"order_date": date(2025, 12, 1), "requested_by": "PEDRO"},
        )
        new = _plate(db_conn, "1001")
        [item] = _items(admin)
        assert set(item) == PLATE_KEYS | {"collisions"}
        assert (item["id"], item["plate_number"], item["is_possible_duplicate"]) == (new, "ABC123", True)
        assert item["order"] == {
            "id": _row(db_conn, new)["order_id"], "order_number": "1001", "order_date": "2026-01-10",
            "customer": "TRANSITOS SAS", "production_status": "pending",
        }
        [other] = item["collisions"]
        assert set(other) == PLATE_KEYS
        assert (other["id"], other["quantity"], other["city"], other["is_possible_duplicate"]) == (
            old, 2, "CALI", False,
        )
        assert other["order"] == {
            "id": _row(db_conn, old)["order_id"], "order_number": "900", "order_date": "2025-12-01",
            "customer": "PEDRO", "production_status": "pending",
        }

    def test_a_flagged_pair_of_one_order_list_each_other(self, admin, db_conn):
        _order(db_conn, plates=({"plate_number": "ABC123", "is_possible_duplicate": True},) * 2)
        db_conn.commit()
        first, second = _items(admin)
        assert first["id"] < second["id"]
        assert [p["id"] for p in first["collisions"]] == [second["id"]]
        assert [p["id"] for p in second["collisions"]] == [first["id"]]

    def test_order_of_items_and_collisions(self, admin, db_conn):
        late = _plate(db_conn, "1", order={"order_date": date(2026, 3, 1)})
        early = _plate(db_conn, "2", order={"order_date": date(2026, 1, 1)})
        middle = _plate(db_conn, "3", order={"order_date": date(2026, 2, 1)})
        first = _plate(db_conn, "4", plate_number="AAA111", order={"order_date": date(2026, 4, 1)})
        items = _items(admin)
        assert [item["id"] for item in items] == [first, early, middle, late]
        assert [p["id"] for p in items[2]["collisions"]] == [early, late]

    def test_voided_plates_are_listed_but_never_a_collision(self, admin, db_conn):
        voided = _plate(db_conn, "1", is_voided=True)
        live = _plate(db_conn, "2")
        by_id = {item["id"]: item for item in _items(admin)}
        assert by_id[live]["collisions"] == []
        assert by_id[voided]["is_voided"] is True
        assert [p["id"] for p in by_id[voided]["collisions"]] == [live]

    def test_a_plate_without_a_number_collides_with_nothing(self, admin, db_conn):
        _plate(db_conn, "1", plate_number=None)
        _plate(db_conn, "2", plate_number=None)
        assert [item["collisions"] for item in _items(admin)] == [[], []]

    def test_empty_queue(self, admin, db_conn):
        _plate(db_conn, is_possible_duplicate=False)
        assert admin.get(URL, query_string=FLAGGED).get_json() == {"items": []}

    @pytest.mark.parametrize("query", [{}, {"possible_duplicate": "false"}, {"possible_duplicate": ""}])
    def test_any_other_filter_is_400(self, admin, query):
        _assert_error(admin.get(URL, query_string=query), 400, "invalid_filter")


class TestEdit:
    def test_saves_the_fields_clears_the_flag_and_answers_the_item(self, admin, db_conn):
        other = _plate(db_conn, "900", plate_number="XYZ12A", plate_type="MOTO PARTICULAR", is_possible_duplicate=False)
        plate_id = _plate(db_conn, city="CALI")
        body = _saved(_patch(admin, plate_id, {
            "plate_type": "moto particular", "plate_number": "xyz 12a", "quantity": 3,
        }))
        assert set(body) == PLATE_KEYS | {"collisions"}
        row = _row(db_conn, plate_id)
        expected = ("MOTO PARTICULAR", "XYZ12A", 3, False, False, "CALI")
        names = ("plate_type", "plate_number", "quantity", "is_voided", "is_possible_duplicate", "city")
        assert tuple(row[n] for n in names) == tuple(body[n] for n in names) == expected
        assert body["order"]["order_number"] == "1001"
        assert [p["id"] for p in body["collisions"]] == [other]
        assert _items(admin) == []

    def test_omitted_fields_keep_their_value(self, admin, db_conn):
        plate_id = _plate(db_conn, is_voided=True)
        before = _row(db_conn, plate_id)
        _saved(_patch(admin, plate_id, {"quantity": 4}))
        assert _row(db_conn, plate_id) == {**before, "quantity": 4, "is_possible_duplicate": False}

    def test_sending_the_stored_values_still_clears_the_flag(self, admin, db_conn):
        plate_id = _plate(db_conn)
        before = _row(db_conn, plate_id)
        _saved(_patch(admin, plate_id, {"quantity": before["quantity"]}))
        assert _row(db_conn, plate_id) == {**before, "is_possible_duplicate": False}

    def test_edits_a_plate_that_is_not_flagged(self, admin, db_conn):
        plate_id = _plate(db_conn, is_possible_duplicate=False)
        assert _saved(_patch(admin, plate_id, {"quantity": 0}))["quantity"] == 0

    @pytest.mark.parametrize("number", [None, "", "  "])
    def test_null_or_blank_clears_the_number(self, admin, db_conn, number):
        plate_id = _plate(db_conn)
        assert _saved(_patch(admin, plate_id, {"plate_number": number}))["plate_number"] is None
        assert _row(db_conn, plate_id)["plate_number"] is None

    def test_inventory_follows_the_quantity_and_the_void(self, admin, db_conn):
        plate_id = _plate(db_conn, quantity=5)
        assert _consumed(db_conn) == 5
        _saved(_patch(admin, plate_id, {"quantity": 20}))
        assert _consumed(db_conn) == 20
        assert _saved(_patch(admin, plate_id, {"is_voided": True}))["is_voided"] is True
        assert _row(db_conn, plate_id)["is_voided"] is True
        assert _consumed(db_conn) == 0

    def test_the_price_is_retaken_only_when_the_type_changes(self, admin, db_conn):
        pricing_repository.set_price(db_conn, "CARRO PARTICULAR", Decimal("100000"), "test")
        pricing_repository.set_price(db_conn, "MOTO PARTICULAR", Decimal("60000"), "test")
        plate_id = _plate(db_conn, unit_price=Decimal("85000"))
        _saved(_patch(admin, plate_id, {"quantity": 2, "plate_type": "CARRO PARTICULAR"}))
        assert _row(db_conn, plate_id)["unit_price"] == Decimal("85000")
        _saved(_patch(admin, plate_id, {"plate_type": "MOTO PARTICULAR", "plate_number": "ABC12D"}))
        assert _row(db_conn, plate_id)["unit_price"] == Decimal("60000")

    def test_the_ownership_card_follows_the_number(self, admin, db_conn):
        customer_id = customers_repository.resolve_or_create_customer(db_conn, "ANA PEREZ", type="CLIENTE")
        cards = {
            number: customers_repository.create_ownership_card(
                db_conn, customer_id, transit_license=f"LT-{number}", plate_number=number,
            )
            for number in ("ABC123", "DEF456")
        }
        plate_id = _plate(db_conn, order={"customer_id": customer_id})
        assert _row(db_conn, plate_id)["ownership_card_id"] == cards["ABC123"]
        _saved(_patch(admin, plate_id, {"plate_number": "DEF456"}))
        assert _row(db_conn, plate_id)["ownership_card_id"] == cards["DEF456"]
        _saved(_patch(admin, plate_id, {"plate_number": "GHI789"}))
        assert _row(db_conn, plate_id)["ownership_card_id"] is None

    @pytest.mark.parametrize(("body", "field"), [
        ({"plate_type": None}, "plate_type"),
        ({"plate_type": "  "}, "plate_type"),
        ({"plate_type": "BICICLETA"}, "plate_type"),
        ({"quantity": -1}, "quantity"),
        ({"quantity": "5"}, "quantity"),
        ({"quantity": 1.5}, "quantity"),
        ({"quantity": True}, "quantity"),
        ({"quantity": None}, "quantity"),
        ({"quantity": 100_001}, "quantity"),
        ({"plate_number": "ABC12D"}, "plate_number"),
        ({"plate_type": "MOTO PARTICULAR", "plate_number": "DEF456"}, "plate_number"),
    ])
    def test_a_bad_field_is_400_and_writes_nothing(self, admin, db_conn, body, field):
        plate_id = _plate(db_conn)
        before = _row(db_conn, plate_id)
        error = _assert_error(_patch(admin, plate_id, {"is_voided": True, **body}), 400, "invalid_fields")
        assert set(error["fields"]) == {field}
        assert error["fields"][field]
        assert _row(db_conn, plate_id) == before

    def test_every_bad_field_comes_at_once(self, admin, db_conn):
        plate_id = _plate(db_conn)
        body = {"plate_type": "", "quantity": -1}
        error = _assert_error(_patch(admin, plate_id, body), 400, "invalid_fields")
        assert error["fields"]["plate_type"] == MSG_PLATE_TYPE_REQUIRED
        assert "100.000" in error["fields"]["quantity"]

    def test_an_old_number_that_does_not_fit_never_blocks(self, admin, db_conn):
        plate_id = _plate(db_conn, plate_number="VIEJA 1")
        assert _saved(_patch(admin, plate_id, {"quantity": 2}))["quantity"] == 2
        body = _saved(_patch(admin, plate_id, {"quantity": 3, "plate_number": "vieja1"}))
        assert (body["quantity"], body["plate_number"]) == (3, "VIEJA 1")
        assert _saved(_patch(admin, plate_id, {"plate_type": "REMOLQUE"}))["plate_type"] == "REMOLQUE"
        assert _saved(_patch(admin, plate_id, {"is_voided": True}))["is_voided"] is True
        assert _row(db_conn, plate_id)["plate_number"] == "VIEJA 1"

    def test_a_new_number_is_stored_clean(self, admin, db_conn):
        plate_id = _plate(db_conn, plate_number="XYZ999")
        assert _saved(_patch(admin, plate_id, {"plate_number": "abc 123"}))["plate_number"] == "ABC123"
        assert _row(db_conn, plate_id)["plate_number"] == "ABC123"


class TestReviewMark:
    def test_clears_and_sets_only_the_flag(self, admin, db_conn):
        plate_id = _plate(db_conn, quantity=3, unit_price=Decimal("85000"))
        before = _row(db_conn, plate_id)
        _set_consumed(db_conn, 77)
        for _ in range(2):  # repeating a mark is fine
            assert _saved(_patch(admin, plate_id, {"is_possible_duplicate": False}))["is_possible_duplicate"] is False
            assert _row(db_conn, plate_id) == {**before, "is_possible_duplicate": False}
            assert _items(admin) == []
        for _ in range(2):
            assert _saved(_patch(admin, plate_id, {"is_possible_duplicate": True}))["is_possible_duplicate"] is True
            assert _row(db_conn, plate_id) == before
            assert [item["id"] for item in _items(admin)] == [plate_id]
        assert _consumed(db_conn) == 77


class TestInvalidBody:
    @pytest.mark.parametrize("body", [
        {}, [], "texto", None,
        {"city": "CALI"},
        {"quantity": 2, "unit_price": 1},
        {"is_possible_duplicate": True, "quantity": 2},
        {"is_possible_duplicate": False, "is_voided": True},
        {"is_possible_duplicate": None},
        {"is_possible_duplicate": "false"},
        {"is_possible_duplicate": 0},
        {"is_voided": None},
        {"is_voided": "true"},
        {"is_voided": 1},
        {"plate_type": 5},
        {"plate_number": 123},
        {"plate_number": ["ABC123"]},
    ])
    def test_is_400_and_writes_nothing(self, admin, db_conn, body):
        plate_id = _plate(db_conn)
        before = _row(db_conn, plate_id)
        _assert_error(_patch(admin, plate_id, body), 400, "invalid_body")
        assert _row(db_conn, plate_id) == before

    def test_a_body_that_is_not_json(self, admin, db_conn):
        resp = admin.patch(_url(_plate(db_conn)), data="{", content_type="application/json", headers=XHR)
        _assert_error(resp, 400, "invalid_body")


class TestDelete:
    def test_deletes_the_plate_and_resets_the_inventory(self, admin, db_conn):
        plate_id = _plate(db_conn, quantity=7)
        assert _consumed(db_conn) == 7
        resp = _delete(admin, plate_id)
        assert (resp.status_code, resp.data) == (204, b"")
        assert resp.headers["Cache-Control"] == "no-store"
        assert _row(db_conn, plate_id) is None
        assert _consumed(db_conn) == 0

    def test_one_flagged_survivor_loses_its_flag(self, admin, db_conn):
        first, second = _plate(db_conn, "1"), _plate(db_conn, "2")
        assert _delete(admin, first).status_code == 204
        assert _row(db_conn, second)["is_possible_duplicate"] is False

    def test_two_flagged_survivors_keep_it(self, admin, db_conn):
        first, *others = [_plate(db_conn, str(n)) for n in range(3)]
        assert _delete(admin, first).status_code == 204
        assert [_row(db_conn, plate_id)["is_possible_duplicate"] for plate_id in others] == [True, True]


class TestAccess:
    def _refused(self, client, db_conn, plate_id: int, status: int, code: str) -> None:
        before = _row(db_conn, plate_id)
        _assert_error(client.get(URL, query_string=FLAGGED), status, code)
        _assert_error(_patch(client, plate_id, {"quantity": 9}), status, code)
        _assert_error(_patch(client, plate_id, {"is_possible_duplicate": False}), status, code)
        _assert_error(_delete(client, plate_id), status, code)
        assert _row(db_conn, plate_id) == before

    def test_without_a_token_is_401(self, client, db_conn):
        self._refused(client, db_conn, _plate(db_conn), 401, "not_authenticated")

    def test_without_the_permission_is_403(self, client, db_conn):
        plate_id = _plate(db_conn)
        _custom_role_user(db_conn, ("records.view", "records.delete", "orders.capture"))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        self._refused(client, db_conn, plate_id, 403, "forbidden")

    def test_duplicates_review_alone_is_enough(self, client, db_conn):
        plate_id = _plate(db_conn)
        _custom_role_user(db_conn, ("duplicates.review",))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        assert [item["id"] for item in _items(client)] == [plate_id]
        _saved(_patch(client, plate_id, {"quantity": 2}))
        _saved(_patch(client, plate_id, {"is_possible_duplicate": True}))
        assert _delete(client, plate_id).status_code == 204

    def test_without_the_header_is_403(self, admin, db_conn):
        plate_id = _plate(db_conn)
        before = _row(db_conn, plate_id)
        _assert_error(admin.patch(_url(plate_id), json={"quantity": 9}), 403, "missing_requested_with")
        _assert_error(admin.delete(_url(plate_id)), 403, "missing_requested_with")
        assert _row(db_conn, plate_id) == before

    @pytest.mark.parametrize("plate_id", [999_999, 99_999_999_999_999_999_999])
    def test_an_unknown_plate_is_404(self, admin, plate_id):
        _assert_error(_patch(admin, plate_id, {"quantity": 2}), 404, "not_found")
        _assert_error(_patch(admin, plate_id, {"is_possible_duplicate": False}), 404, "not_found")
        _assert_error(_delete(admin, plate_id), 404, "not_found")


class TestJinjaReview:
    """/review runs the same service functions without the PATCH's checks."""

    def _post(self, client, action: str, **data):
        from app.web.app import app as flask_app

        flask_app.config["WTF_CSRF_ENABLED"] = False  # restored by the client fixture
        resp = client.post(f"/review/{action}", data=data)
        assert (resp.status_code, resp.headers["Location"]) == (302, "/review")

    def test_update_still_saves_a_number_that_does_not_fit_its_type(self, admin, db_conn):
        plate_id = _plate(db_conn)
        self._post(
            admin, "update", plate_id=plate_id, plate_type="CARRO PARTICULAR", plate_number="no cabe", quantity="2",
        )
        row = _row(db_conn, plate_id)
        assert (row["plate_number"], row["quantity"], row["is_possible_duplicate"]) == ("no cabe", 2, False)

    def test_an_unknown_plate_still_redirects(self, admin, db_conn):
        self._post(admin, "update", plate_id=999_999, plate_type="CARRO PARTICULAR", quantity="1")
        self._post(admin, "resolve", plate_id=999_999)
        self._post(admin, "delete", plate_id=999_999)
