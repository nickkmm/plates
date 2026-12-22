from __future__ import annotations

import io

import openpyxl
import pytest

from app.customers import repository as customers_repository
from app.customers import service
from tests.api._helpers import XHR, api_login
from tests.api.test_orders_create_api import _body, _count, _created, _post
from tests.api.test_production_api import _assert_error
from tests.conftest import PRODUCCION_PASSWORD, PRODUCCION_USERNAME, TEST_PASSWORD, TEST_USERNAME

COMPANY_DOCUMENT = {"document_type": "CÉDULA", "document_number": "1000000001"}
OWN_DOCUMENT = {"document_type": "CÉDULA", "document_number": "1000000002"}
NO_DOCUMENT = {"document_type": None, "document_number": None}


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


@pytest.fixture
def company(admin, db_conn) -> int:
    company_id = customers_repository.resolve_or_create_customer(
        db_conn, "FLOTA ANDINA SAS", type="EMPRESA", phone="3000000001", **COMPANY_DOCUMENT,
    )
    db_conn.commit()
    return company_id


@pytest.fixture
def member(db_conn, company) -> int:
    member_id = customers_repository.resolve_or_create_customer(
        db_conn, "FLOTA ANA", phone="3000000002", parent_customer_id=company,
    )
    db_conn.commit()
    return member_id


def _customer(db_conn, name: str) -> int:
    customer_id = customers_repository.resolve_or_create_customer(db_conn, name)
    db_conn.commit()
    return customer_id


def _set_parent(client, customer_id: int, parent_id: object):
    return client.patch(f"/api/customers/{customer_id}", json={"parent_customer_id": parent_id}, headers=XHR)


def _order(client, name: str, customer: dict, number: str = "3000", plate: str = "AAA111", **overrides):
    line = {"line_type": "placa", "plate_type": "CARRO PARTICULAR", "plate_number": plate, "city": "BOGOTÁ"}
    return _post(client, _body(requested_by=name, customer=customer, order_number=number, lines=[line], **overrides))


class TestBelongsTo:
    def test_a_customer_is_put_under_a_company_and_taken_out(self, admin, db_conn, company):
        ana = _customer(db_conn, "ANA")
        body = _set_parent(admin, ana, company).get_json()
        assert body["parent"] == {"id": company, "name": "FLOTA ANDINA SAS"}
        assert body["billing"] == {"name": "FLOTA ANDINA SAS", **COMPANY_DOCUMENT}
        assert admin.get(f"/api/customers/{company}").get_json()["members"] == [{"id": ana, "name": "ANA"}]
        assert _set_parent(admin, ana, None).get_json()["parent"] is None

    def test_an_edit_without_the_key_keeps_the_company(self, admin, company, member):
        body = admin.patch(f"/api/customers/{member}", json={"phone": "3000000009"}, headers=XHR).get_json()
        assert (body["phone"], body["parent"]["id"]) == ("3000000009", company)

    def test_the_list_says_whose_company_each_one_is(self, admin, company, member):
        items = {item["id"]: item["parent"] for item in admin.get("/api/customers").get_json()["items"]}
        assert items == {company: None, member: {"id": company, "name": "FLOTA ANDINA SAS"}}

    def test_there_is_only_one_level(self, admin, db_conn, company, member):
        other = _customer(db_conn, "OTRA")
        cases = [
            (other, member, "FLOTA ANA ya pertenece a FLOTA ANDINA SAS. Elige esa empresa."),
            (company, other, service.MSG_PARENT_HAS_MEMBERS),
            (other, other, service.MSG_PARENT_SELF),
            (other, 999999, service.MSG_PARENT_NOT_FOUND),
        ]
        for customer_id, parent_id, message in cases:
            error = _assert_error(_set_parent(admin, customer_id, parent_id), 400, "invalid_fields")
            assert error["fields"] == {"parent_customer_id": message}

    def test_a_malformed_company_is_400(self, admin, company, member):
        _assert_error(_set_parent(admin, member, "1"), 400, "invalid_body")


class TestOrders:
    def test_a_member_needs_no_document_and_bills_to_the_company(self, admin, company, member):
        customer = _created(_order(admin, "FLOTA ANA", NO_DOCUMENT))["customer"]
        assert (customer["id"], customer["phone"], customer["document_number"]) == (member, "3000000002", None)
        assert customer["company"] == {"id": company, "name": "FLOTA ANDINA SAS"}
        assert customer["billing"] == {"name": "FLOTA ANDINA SAS", **COMPANY_DOCUMENT}

    def test_the_company_document_is_not_copied_to_the_member(self, admin, db_conn, member):
        _created(_order(admin, "FLOTA ANA", COMPANY_DOCUMENT))
        stored = customers_repository.get_customer(db_conn, member)
        assert stored is not None and stored.document_number is None

    def test_a_member_with_its_own_document_bills_to_itself(self, admin, member):
        customer = _created(_order(admin, "FLOTA ANA", OWN_DOCUMENT))["customer"]
        assert (customer["billing"]["name"], customer["billing"]["document_number"]) == ("FLOTA ANA", "1000000002")

    def test_a_new_person_is_created_under_the_company_without_a_warning(self, admin, company):
        customer = _created(_order(admin, "FLOTA LUIS", {**COMPANY_DOCUMENT, "parent_customer_id": company}))["customer"]
        assert (customer["name"], customer["company"]["id"], customer["document_number"]) == ("FLOTA LUIS", company, None)

    def test_two_members_may_share_their_own_document(self, admin, db_conn, company, member):
        customers_repository.resolve_or_create_customer(db_conn, "FLOTA ANA", **OWN_DOCUMENT)
        db_conn.commit()
        customer = {**OWN_DOCUMENT, "parent_customer_id": company}
        assert _created(_order(admin, "FLOTA LUIS", customer))["customer"]["document_number"] == "1000000002"

    def test_outside_the_group_the_warning_names_the_company(self, admin, company, member):
        error = _assert_error(_order(admin, "LUIS", COMPANY_DOCUMENT), 409, "customer_document_exists")
        ref = {"id": company, "name": "FLOTA ANDINA SAS"}
        assert error["customers"] == [{**ref, "company": ref}]

    def test_a_person_is_not_offered_as_a_company(self, admin, db_conn, company):
        customers_repository.resolve_or_create_customer(db_conn, "ANA", type="CLIENTE", **OWN_DOCUMENT)
        db_conn.commit()
        error = _assert_error(_order(admin, "LUIS", OWN_DOCUMENT), 409, "customer_document_exists")
        assert [c["company"] for c in error["customers"]] == [None]

    def test_a_new_person_under_a_member_is_refused(self, admin, db_conn, member):
        error = _assert_error(
            _order(admin, "LUIS", {**OWN_DOCUMENT, "parent_customer_id": member}), 400, "invalid_fields",
        )
        assert list(error["fields"]) == ["customer.parent_customer_id"]
        assert _count(db_conn) == 0

    def test_a_company_without_a_document_does_not_replace_the_person_one(self, admin, db_conn):
        company = _customer(db_conn, "SIN DOCUMENTO SAS")
        resp = _order(admin, "LUIS", {**NO_DOCUMENT, "parent_customer_id": company})
        assert "customer.document_number" in _assert_error(resp, 400, "invalid_fields")["fields"]

    def test_an_old_name_with_the_company_document_is_the_member(self, admin, member):
        admin.patch(f"/api/customers/{member}", json={"name": "FLOTA ANA LOPEZ", **OWN_DOCUMENT}, headers=XHR)
        customer = _created(_order(admin, "FLOTA ANA", COMPANY_DOCUMENT))["customer"]
        assert (customer["id"], customer["document_number"]) == (member, "1000000002")


class TestFilter:
    @pytest.fixture
    def orders(self, admin, company, member):
        for number, (name, customer, plate) in enumerate([
            ("FLOTA ANDINA SAS", COMPANY_DOCUMENT, "AAA111"), ("FLOTA ANA", NO_DOCUMENT, "AAA222"),
            ("PEDRO", OWN_DOCUMENT, "AAA333"),
        ], start=1):
            _created(_order(admin, name, customer, number=str(number), plate=plate))

    def _names(self, client, **query) -> dict[str, str | None]:
        items = client.get("/api/orders", query_string=query).get_json()["items"]
        return {item["customer"]: item["company"] for item in items}

    def test_the_whole_group_or_one_person(self, admin, company, orders):
        group = {"FLOTA ANDINA SAS": None, "FLOTA ANA": "FLOTA ANDINA SAS"}
        assert self._names(admin, company_id=company) == group
        assert self._names(admin, customer="flota ana") == {"FLOTA ANA": "FLOTA ANDINA SAS"}
        assert set(self._names(admin)) == {*group, "PEDRO"}

    def test_a_bad_company_is_400(self, admin, orders):
        _assert_error(admin.get("/api/orders?company_id=x"), 400, "invalid_filter")

    def test_the_export_follows_the_filter_and_names_the_company(self, admin, company, orders):
        resp = admin.get(f"/api/orders/export.xlsx?company_id={company}")
        rows = list(openpyxl.load_workbook(io.BytesIO(resp.data)).active.iter_rows(values_only=True))
        assert {(row[2], row[-1]) for row in rows[1:]} == {("FLOTA ANDINA SAS", None), ("FLOTA ANA", "FLOTA ANDINA SAS")}

    def test_the_companies_are_listed_for_whoever_reads_orders(self, client, company, orders):
        assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200
        assert client.get("/api/orders/companies").get_json() == {"items": [{"id": company, "name": "FLOTA ANDINA SAS"}]}
