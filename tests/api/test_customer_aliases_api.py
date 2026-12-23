from __future__ import annotations

import pytest

from app.customers import repository as customers_repository
from tests.api._helpers import XHR, api_login
from tests.api.test_orders_create_api import _body, _count, _created, _post
from tests.api.test_production_api import _assert_error
from tests.conftest import TEST_PASSWORD, TEST_USERNAME

DOCUMENT = {"document_type": "CÉDULA", "document_number": "1000000001"}
OTHER_DOCUMENT = {"document_type": "CÉDULA", "document_number": "1000000002"}


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


@pytest.fixture
def renamed(admin, db_conn) -> int:
    customer_id = customers_repository.resolve_or_create_customer(db_conn, "ANA", **DOCUMENT)
    db_conn.commit()
    resp = admin.patch(f"/api/customers/{customer_id}", json={"name": "ANA LOPEZ"}, headers=XHR)
    assert resp.status_code == 200
    return customer_id


class TestAliases:
    def test_an_order_under_the_old_name_goes_to_the_customer(self, admin, db_conn, renamed):
        body = _created(_post(admin, _body(requested_by="ana", customer=DOCUMENT)))
        assert (body["customer"]["id"], body["requested_by"]) == (renamed, "ANA LOPEZ")
        assert _count(db_conn, "customers") == 1

    def test_the_same_name_with_another_document_is_another_customer(self, admin, db_conn, renamed):
        body = _created(_post(admin, _body(requested_by="ANA", customer=OTHER_DOCUMENT)))
        assert body["customer"]["id"] != renamed
        assert body["requested_by"] == "ANA"

    def test_editing_an_order_with_the_old_name_keeps_the_stored_one(self, admin, renamed):
        order = _created(_post(admin, _body(requested_by="ANA LOPEZ", customer=DOCUMENT)))
        edit = {"order_date": "2026-01-01", "order_number": "3000", "requested_by": "ANA", "is_voided": False, "lines": []}
        saved = admin.put(f"/api/orders/{order['id']}", json=edit, headers=XHR).get_json()
        assert (saved["customer"]["id"], saved["requested_by"]) == (renamed, "ANA LOPEZ")

    def test_the_search_finds_the_old_name(self, admin, db_conn, renamed):
        customers_repository.update_customer(
            db_conn, renamed, name="LUISA", type=None, document_type=None, document_number=None, document_relation=None,
            phone=None, email=None, address=None, neighborhood=None, municipality=None,
        )
        db_conn.commit()
        items = admin.get("/api/customers", query_string={"q": "ana lopez"}).get_json()["items"]
        assert [item["name"] for item in items] == ["LUISA"]

    def test_going_back_to_an_old_name_frees_it(self, admin, db_conn, renamed):
        assert admin.patch(f"/api/customers/{renamed}", json={"name": "ANA"}, headers=XHR).status_code == 200
        assert customers_repository.list_aliases(db_conn) == {renamed: ["ANA LOPEZ"]}


class TestRepeatedDocument:
    def test_a_new_customer_with_a_stored_document_asks_first(self, admin, db_conn, renamed):
        error = _assert_error(_post(admin, _body(requested_by="ANITA", customer=DOCUMENT)), 409, "customer_document_exists")
        assert error["customers"] == [{"id": renamed, "name": "ANA LOPEZ", "company": None}]
        assert _count(db_conn) == 0

    def test_it_is_created_once_confirmed(self, admin, renamed):
        body = _created(_post(admin, _body(requested_by="ANITA", customer=DOCUMENT, confirm_new_customer=True)))
        assert body["customer"]["id"] != renamed

    def test_the_document_is_compared_in_its_stored_form(self, admin, renamed):
        typed = {**DOCUMENT, "document_number": "1.000.000.001"}
        _assert_error(_post(admin, _body(requested_by="ANITA", customer=typed)), 409, "customer_document_exists")
