from __future__ import annotations

import json

import pytest

from app.auth import repository as auth_repository
from app.customers import repository as customers_repository
from tests.api._helpers import XHR, api_login
from tests.api.test_orders_api import _order
from tests.api.test_production_api import _assert_error, _custom_role_user
from tests.conftest import PUNTO_VENTA_PASSWORD, PUNTO_VENTA_USERNAME, TEST_PASSWORD, TEST_USERNAME


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


def _customer(db_conn, name: str, **fields) -> int:
    customer_id = customers_repository.resolve_or_create_customer(db_conn, name, **fields)
    db_conn.commit()
    return customer_id


def _merge(client, kept_id: int, merged_id: object):
    return client.post(f"/api/customers/{kept_id}/merge", json={"merged_customer_id": merged_id}, headers=XHR)


def test_every_foreign_key_to_customers_is_moved(db_conn):
    rows = db_conn.execute(
        "SELECT conrelid::regclass::text AS table_name, a.attname AS column_name FROM pg_constraint c "
        "JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1] "
        "WHERE c.contype = 'f' AND c.confrelid = 'customers'::regclass"
    ).fetchall()
    assert {(row["table_name"], row["column_name"]) for row in rows} == set(customers_repository.CUSTOMER_REFERENCES)


def test_the_orders_and_the_missing_data_go_to_the_kept_customer(admin, db_conn):
    kept = _customer(db_conn, "ANA", type="CLIENTE", phone="3000000001")
    merged = _customer(
        db_conn, "ANITA", type="GESTOR", phone="3000000002", email="ana@example.com", document_type="CÉDULA",
        document_number="1000000001",
    )
    order_id = _order(db_conn, requested_by="ANITA", customer_id=merged)
    db_conn.commit()
    resp = _merge(admin, kept, merged)
    assert resp.status_code == 200, resp.get_json()
    body = resp.get_json()
    assert (body["id"], body["name"], body["type"], body["phone"], body["email"], body["document_number"]) == (
        kept, "ANA", "CLIENTE", "3000000001", "ana@example.com", "1000000001",
    )
    order = db_conn.execute("SELECT customer_id, requested_by FROM production_orders WHERE id = %s", (order_id,)).fetchone()
    assert (order["customer_id"], order["requested_by"]) == (kept, "ANA")
    assert customers_repository.get_customer(db_conn, merged) is None
    found = customers_repository.find_customer(db_conn, "ANITA")
    assert found is not None and found.id == kept
    logged = db_conn.execute(
        "SELECT old_value, new_value, username FROM data_normalization_changes c JOIN users u ON u.id = c.changed_by "
        "WHERE column_name = 'merged_into'"
    ).fetchone()
    assert (logged["new_value"], logged["username"]) == (str(kept), TEST_USERNAME)
    assert json.loads(logged["old_value"])["phone"] == "3000000002"


def test_a_company_merged_into_its_member_leaves_no_loop(admin, db_conn):
    company = _customer(db_conn, "EMPRESA UNO", type="EMPRESA")
    member = _customer(db_conn, "SEDE UNO", parent_customer_id=company)
    other = _customer(db_conn, "SEDE DOS", parent_customer_id=company)
    assert _merge(admin, company, member).status_code == 200
    kept = customers_repository.get_customer(db_conn, company)
    assert kept is not None and kept.parent_customer_id is None
    assert _merge(admin, other, company).status_code == 200
    survivor = customers_repository.get_customer(db_conn, other)
    assert survivor is not None and survivor.parent_customer_id is None


def test_a_member_and_a_company_with_members_are_refused(admin, db_conn):
    company = _customer(db_conn, "EMPRESA UNO")
    member = _customer(db_conn, "SEDE UNO", parent_customer_id=company)
    second = _customer(db_conn, "EMPRESA DOS")
    _customer(db_conn, "SEDE DOS", parent_customer_id=second)
    for kept_id, merged_id in ((member, second), (second, member)):
        _assert_error(_merge(admin, kept_id, merged_id), 409, "customer_merge_refused")


def test_a_customer_with_portal_users_has_to_stay(admin, db_conn):
    portal = _customer(db_conn, "PORTAL UNO")
    other = _customer(db_conn, "ANA")
    auth_repository.create_user(db_conn, username="portaluno", password_hash="x", roles=[])
    db_conn.execute("UPDATE users SET customer_id = %s WHERE username = 'portaluno'", (portal,))
    db_conn.commit()
    _assert_error(_merge(admin, other, portal), 409, "customer_merge_refused")
    assert _merge(admin, portal, other).status_code == 200


def test_refusals(admin, db_conn):
    kept = _customer(db_conn, "ANA")
    _assert_error(_merge(admin, kept, kept), 409, "customer_merge_refused")
    _assert_error(_merge(admin, kept, 9999), 404, "not_found")
    _assert_error(_merge(admin, 9999, kept), 404, "not_found")
    _assert_error(_merge(admin, kept, "1"), 400, "invalid_body")


def test_it_needs_customers_manage(client, db_conn):
    _custom_role_user(db_conn, ("orders.capture", "duplicates.review"))
    assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
    _assert_error(_merge(client, 1, 2), 403, "forbidden")
