from __future__ import annotations

import json
from datetime import date

import pytest

from app.customers import repository as customers_repository
from app.inventory import repository as inventory_repository
from app.shared.normalize_fields import MSG_ORDER_NUMBER, MSG_PHONE
from tests.api._helpers import XHR, api_login
from tests.api.test_orders_api import _order
from tests.api.test_production_api import _assert_error, _custom_role_user
from tests.conftest import PUNTO_VENTA_PASSWORD, PUNTO_VENTA_USERNAME, TEST_PASSWORD, TEST_USERNAME

URL = "/api/review-cases"


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


@pytest.fixture
def reviewer(client, db_conn):
    _custom_role_user(db_conn, ("duplicates.review",))
    assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
    return client


def _cases(client) -> list[dict]:
    resp = client.get(URL)
    assert resp.status_code == 200, resp.get_json()
    assert resp.headers["Cache-Control"] == "no-store"
    return resp.get_json()["items"]


def _only(client) -> dict:
    [case] = _cases(client)
    return case


def _customer(db_conn, name: str, **fields) -> int:
    customer_id = customers_repository.resolve_or_create_customer(db_conn, name, **fields)
    db_conn.commit()
    return customer_id


def _decide(client, case: dict, decision: str | None, **extra):
    body = {"key": case["key"], "fingerprint": case["fingerprint"], "decision": decision, **extra}
    return client.put(f"{URL}/decision", json=body, headers=XHR)


def _correct(client, case: dict, target_id: int, **changes):
    body = {"key": case["key"], "fingerprint": case["fingerprint"], "target_id": target_id, **changes}
    return client.post(f"{URL}/correction", json=body, headers=XHR)


def _changes(db_conn) -> list[tuple]:
    rows = db_conn.execute(
        "SELECT table_name, row_id, column_name, old_value, new_value, username FROM data_normalization_changes c "
        "LEFT JOIN users u ON u.id = c.changed_by ORDER BY c.id"
    ).fetchall()
    return [tuple(row.values()) for row in rows]


def _field_errors(resp) -> dict[str, str]:
    assert resp.status_code == 400, resp.get_json()
    return resp.get_json()["error"]["fields"]


def _plate_id(db_conn, order_id: int) -> int:
    return db_conn.execute("SELECT id FROM plates WHERE order_id = %s", (order_id,)).fetchone()["id"]


def _hint(db_conn, key: str, hint: str) -> None:
    db_conn.execute("INSERT INTO review_hints (case_key, hint) VALUES (%s, %s)", (key, hint))
    db_conn.commit()


class TestDetection:
    def test_clean_data_has_no_cases(self, admin, db_conn):
        _order(db_conn, "4000", plates=({"plate_number": "ABC123", "city": "CALI"}, {"city": None}))
        _customer(db_conn, "ANA", document_type="CÉDULA", document_number="1000000001", phone="3000000001")
        assert _cases(admin) == []

    @pytest.mark.parametrize("number", ["//", "PEDIDO", "901494249", "0012", ""])
    def test_an_invalid_order_number(self, admin, db_conn, number):
        order_id = _order(db_conn, number, plates=({"plate_number": "ABC123", "quantity": 2, "city": "CALI"},))
        db_conn.commit()
        case = _only(admin)
        assert (case["key"], case["kind"], case["value"]) == (
            f"invalid_order_number:{order_id}", "invalid_order_number", number,
        )
        [order] = case["orders"]
        assert (order["id"], order["order_date"], order["customer"]) == (order_id, "2026-01-10", "TRANSITOS SAS")
        assert [(p["plate_number"], p["quantity"], p["city"]) for p in order["plates"]] == [("ABC123", 2, "CALI")]

    def test_a_repeated_order_number_lists_every_order_by_date(self, admin, db_conn):
        late = _order(db_conn, "4000", order_date=date(2026, 2, 1))
        early = _order(db_conn, "4000", order_date=date(2026, 1, 1))
        db_conn.commit()
        case = _only(admin)
        assert case["key"] == "repeated_order_number:4000"
        assert [order["id"] for order in case["orders"]] == [early, late]

    def test_an_unknown_city_points_at_its_plate(self, admin, db_conn):
        order_id = _order(db_conn, plates=({"city": "PALMX"},))
        db_conn.commit()
        case = _only(admin)
        assert (case["kind"], case["value"], case["plate_id"]) == ("unknown_city", "PALMX", _plate_id(db_conn, order_id))

    def test_a_shared_document_ignores_its_format_and_customers_of_one_company(self, admin, db_conn):
        company = _customer(db_conn, "EMPRESA UNO", document_type="NIT", document_number="900000001-1")
        _customer(db_conn, "SEDE UNO", document_number="900000001-1", parent_customer_id=company)
        assert _cases(admin) == []
        other = _customer(db_conn, "OTRA", document_number="9000000011")
        case = _only(admin)
        assert case["kind"] == "shared_document"
        assert company in {customer["id"] for customer in case["customers"]} and other in {
            customer["id"] for customer in case["customers"]
        }

    def test_an_invalid_phone_with_its_orders(self, admin, db_conn):
        customer_id = _customer(db_conn, "ANA", phone="30012")
        _order(db_conn, requested_by="ANA", customer_id=customer_id)
        db_conn.commit()
        [customer] = _only(admin)["customers"]
        assert (customer["id"], customer["phone"], customer["order_count"], customer["last_order_date"]) == (
            customer_id, "30012", 1, "2026-01-10",
        )

    def test_a_quantity_is_a_case_only_with_a_hint(self, admin, db_conn):
        plate_id = _plate_id(db_conn, _order(db_conn))
        db_conn.commit()
        assert _cases(admin) == []
        _hint(db_conn, f"plate_quantity:{plate_id}", "En la ciudad decía 2.")
        case = _only(admin)
        assert (case["kind"], case["value"], case["hint"]) == ("plate_quantity", "1", "En la ciudad decía 2.")


class TestDecision:
    def test_an_accepted_case_leaves_and_null_brings_it_back(self, admin, db_conn):
        _order(db_conn, "//")
        db_conn.commit()
        case = _only(admin)
        assert _decide(admin, case, "accepted").status_code == 204
        assert _cases(admin) == []
        assert _decide(admin, case, None).status_code == 204
        assert _cases(admin) == [case]

    def test_an_accepted_case_returns_when_its_data_changes(self, admin, db_conn):
        _order(db_conn, "4000")
        _order(db_conn, "4000")
        db_conn.commit()
        assert _decide(admin, _only(admin), "accepted").status_code == 204
        _order(db_conn, "4000")
        db_conn.commit()
        assert len(_only(admin)["orders"]) == 3

    def test_a_postponed_case_goes_last(self, admin, db_conn):
        first = _order(db_conn, "//")
        _order(db_conn, "PEDIDO")
        db_conn.commit()
        assert _decide(admin, _cases(admin)[0], "postponed").status_code == 204
        cases = _cases(admin)
        assert [case["is_postponed"] for case in cases] == [False, True]
        assert cases[1]["key"] == f"invalid_order_number:{first}"

    def test_refusals(self, admin, db_conn):
        _order(db_conn, "//")
        db_conn.commit()
        case = _only(admin)
        _assert_error(_decide(admin, case | {"fingerprint": "otro"}, "accepted"), 409, "review_case_changed")
        _assert_error(_decide(admin, case | {"key": "invalid_order_number:999"}, "accepted"), 404, "not_found")
        _assert_error(_decide(admin, case, "maybe"), 400, "invalid_body")
        _assert_error(_decide(admin, case, "accepted", extra=1), 400, "invalid_body")
        assert _cases(admin) == [case]


class TestCorrection:
    def test_an_order_number_is_normalized_and_logged_with_its_user(self, admin, db_conn):
        order_id = _order(db_conn, "//")
        db_conn.commit()
        assert _correct(admin, _only(admin), order_id, order_number="N° 4001").status_code == 204
        assert _cases(admin) == []
        assert _changes(db_conn) == [("production_orders", order_id, "order_number", "//", "4001", TEST_USERNAME)]

    def test_an_order_number_must_be_valid_free_and_different(self, admin, db_conn):
        first = _order(db_conn, "4000")
        _order(db_conn, "4000")
        _order(db_conn, "4001", requested_by="OTRO CLIENTE")
        db_conn.commit()
        case = _only(admin)
        assert _field_errors(_correct(admin, case, first, order_number="abc")) == {"order_number": MSG_ORDER_NUMBER}
        assert "OTRO CLIENTE" in _field_errors(_correct(admin, case, first, order_number="4001"))["order_number"]
        assert "distinto" in _field_errors(_correct(admin, case, first, order_number="4000"))["order_number"]
        assert _changes(db_conn) == []

    def test_a_city_must_be_one_of_the_list(self, admin, db_conn):
        plate_id = _plate_id(db_conn, _order(db_conn, plates=({"city": "PALMX"},)))
        db_conn.commit()
        case = _only(admin)
        assert set(_field_errors(_correct(admin, case, plate_id, city="NADA"))) == {"city"}
        assert set(_field_errors(_correct(admin, case, plate_id, city=None))) == {"city"}
        assert _correct(admin, case, plate_id, city="palmira").status_code == 204
        assert _changes(db_conn) == [("plates", plate_id, "city", "PALMX", "PALMIRA", TEST_USERNAME)]

    def test_a_quantity_closes_its_case_and_recalculates_the_inventory(self, admin, db_conn):
        plate_id = _plate_id(db_conn, _order(db_conn, plates=({"plate_number": "ABC123", "city": None},)))
        inventory_repository.recalc_inventory(db_conn)
        _hint(db_conn, f"plate_quantity:{plate_id}", "En la ciudad decía 2.")
        case = _only(admin)
        for quantity in (0, "2", True, 100_001):
            assert set(_field_errors(_correct(admin, case, plate_id, quantity=quantity))) == {"quantity"}
        assert _correct(admin, case, plate_id, quantity=2, city="CALI").status_code == 204
        assert _cases(admin) == []
        assert [change[2:5] for change in _changes(db_conn)] == [("city", None, "CALI"), ("quantity", "1", "2")]
        consumed = db_conn.execute(
            "SELECT consumed FROM inventory_categories WHERE category = 'CARRO PARTICULAR'"
        ).fetchone()["consumed"]
        assert consumed == 2

    def test_a_phone_is_checked_and_can_be_cleared(self, admin, db_conn):
        customer_id = _customer(db_conn, "ANA", phone="30012")
        case = _only(admin)
        assert _field_errors(_correct(admin, case, customer_id, phone="300")) == {"phone": MSG_PHONE}
        assert _correct(admin, case, customer_id, phone=None).status_code == 204
        assert _changes(db_conn) == [("customers", customer_id, "phone", "30012", None, TEST_USERNAME)]

    def test_a_document_of_one_of_the_customers(self, admin, db_conn):
        document = {"document_type": "CÉDULA", "document_number": "1000000001"}
        _customer(db_conn, "ANA", **document)
        second = _customer(db_conn, "LUIS", **document)
        assert _correct(admin, _only(admin), second, document_number="1000000002").status_code == 204
        assert _cases(admin) == []

    def test_only_the_fields_and_rows_of_the_case(self, admin, db_conn):
        order_id = _order(db_conn, "//")
        other = _order(db_conn, "4000")
        db_conn.commit()
        case = _only(admin)
        _assert_error(_correct(admin, case, order_id, city="CALI"), 400, "invalid_body")
        _assert_error(_correct(admin, case, order_id), 400, "invalid_body")
        _assert_error(_correct(admin, case, other, order_number="4001"), 400, "invalid_body")
        assert _changes(db_conn) == []


class TestPermissions:
    def test_every_endpoint_needs_duplicates_review(self, client, db_conn):
        _custom_role_user(db_conn, ("customers.manage", "records.view"))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        case = {"key": "invalid_phone:1", "fingerprint": "1"}
        for resp in (
            client.get(URL), client.get(f"{URL}/cities"), _decide(client, case, "accepted"),
            _correct(client, case, 1, phone=None),
        ):
            _assert_error(resp, 403, "forbidden")

    def test_a_customer_correction_also_needs_customers_manage(self, reviewer, db_conn):
        customer_id = _customer(db_conn, "ANA", phone="30012")
        case = _only(reviewer)
        _assert_error(_correct(reviewer, case, customer_id, phone=None), 403, "forbidden")
        assert _decide(reviewer, case, "accepted").status_code == 204

    def test_the_cities_for_a_reviewer(self, reviewer):
        items = reviewer.get(f"{URL}/cities").get_json()["items"]
        assert {"CALI", "COLOMBIA"} <= set(items)


def test_deleting_an_order_keeps_its_data_and_who_did_it(admin, db_conn):
    order_id = _order(db_conn, "//", plates=({"plate_number": "ABC123"},))
    db_conn.commit()
    assert admin.delete(f"/api/orders/{order_id}", headers=XHR).status_code == 204
    [(table, row_id, column, old, new, username)] = _changes(db_conn)
    assert (table, row_id, column, new, username) == ("production_orders", order_id, "deleted", None, TEST_USERNAME)
    snapshot = json.loads(old)
    assert snapshot["order_number"] == "//"
    assert [plate["plate_number"] for plate in snapshot["plates"]] == ["ABC123"]
