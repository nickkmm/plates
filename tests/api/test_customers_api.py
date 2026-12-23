"""Integration tests for the JSON customers API (app/customers/api.py).

The contract under test:
- GET /api/customers searches by name or document number (case- and
  accent-insensitive) and filters by type; GET /api/customers/<id> and
  /ownership-cards read one customer; PATCH /api/customers/<id> changes only
  the fields it is sent, through app/customers/service.py.
- Reading needs customers.manage or orders.capture; PATCH needs
  customers.manage and X-Requested-With.
- Every answer is JSON with Cache-Control: no-store.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

import pytest

from app.customers import repository as customers_repository
from app.shared.cities import MUNICIPALITY_CHOICES
from tests.api._helpers import XHR, api_login
from tests.api.test_orders_api import _order
from tests.conftest import (
    PRODUCCION_PASSWORD,
    PRODUCCION_USERNAME,
    PUNTO_VENTA_PASSWORD,
    PUNTO_VENTA_USERNAME,
    TEST_PASSWORD,
    TEST_USERNAME,
)

LIST_URL = "/api/customers"
SUMMARY_KEYS = {"id", "name", "type", "document_type", "document_number", "phone", "email", "municipality", "parent"}
EDITED_KEYS = (SUMMARY_KEYS - {"parent"}) | {"document_relation", "address", "neighborhood"}
CUSTOMER_KEYS = SUMMARY_KEYS | {"document_relation", "address", "neighborhood", "members", "billing"}


def _url(customer_id: int) -> str:
    return f"{LIST_URL}/{customer_id}"


def _cards_url(customer_id: int) -> str:
    return f"{LIST_URL}/{customer_id}/ownership-cards"


def _patch(client, customer_id: int, body, headers=XHR):
    return client.patch(_url(customer_id), json=body, headers=headers)


def _assert_error(resp, status: int, code: str) -> dict:
    assert resp.status_code == status
    assert resp.content_type == "application/json"
    assert resp.headers["Cache-Control"] == "no-store"
    error = resp.get_json()["error"]
    assert error["code"] == code
    assert error["message"]
    return error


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


@pytest.fixture
def cliente(db_conn) -> int:
    """A CLIENTE with every field filled in."""
    return customers_repository.resolve_or_create_customer(
        db_conn, "GUTIÉRREZ PÉREZ", type="CLIENTE", document_type="CÉDULA", document_number="1144556677",
        document_relation="DUEÑO", phone="3001112233", email="g@correo.com", address="CALLE 1",
        neighborhood="CENTRO", municipality="CALI",
    )


def _stored(db_conn, customer_id: int):
    customer = customers_repository.get_customer(db_conn, customer_id)
    assert customer is not None
    return customer


class TestList:
    def test_searches_the_name_ignoring_case_and_accents(self, admin, db_conn, cliente):
        customers_repository.resolve_or_create_customer(db_conn, "ZAFRAS", document_number="900")
        resp = admin.get(LIST_URL, query_string={"q": "gutierrez"})
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        items = resp.get_json()["items"]
        assert [item["id"] for item in items] == [cliente]
        assert set(items[0]) == SUMMARY_KEYS
        assert items[0]["name"] == "GUTIÉRREZ PÉREZ"

    def test_searches_the_document_number(self, admin, db_conn, cliente):
        customers_repository.resolve_or_create_customer(db_conn, "ZAFRAS", document_number="900")
        items = admin.get(LIST_URL, query_string={"q": "4556"}).get_json()["items"]
        assert [item["id"] for item in items] == [cliente]
        assert items[0]["document_number"] == "1144556677"

    def test_without_filters_lists_every_customer_by_name(self, admin, db_conn):
        customers_repository.resolve_or_create_customer(db_conn, "ZETA")
        customers_repository.resolve_or_create_customer(db_conn, "ALFA")
        items = admin.get(LIST_URL, query_string={"q": "  "}).get_json()["items"]
        assert [item["name"] for item in items] == ["ALFA", "ZETA"]
        assert all(set(item) == SUMMARY_KEYS for item in items)

    def test_filters_by_type(self, admin, db_conn, cliente):
        customers_repository.resolve_or_create_customer(db_conn, "UNA EMPRESA", type="EMPRESA")
        customers_repository.resolve_or_create_customer(db_conn, "SIN TIPO")
        items = admin.get(LIST_URL, query_string={"type": "cliente"}).get_json()["items"]
        assert [item["id"] for item in items] == [cliente]
        assert {item["type"] for item in items} == {"CLIENTE"}

    def test_unknown_type_is_400_invalid_filter(self, admin):
        _assert_error(admin.get(LIST_URL, query_string={"type": "foo"}), 400, "invalid_filter")


class TestMunicipalities:
    def test_lists_every_accepted_municipality(self, point_of_sale):
        resp = point_of_sale.get(f"{LIST_URL}/municipalities")
        assert resp.status_code == 200
        assert resp.get_json() == {"items": list(MUNICIPALITY_CHOICES)}

    def test_needs_a_token(self, client, clean_db):
        _assert_error(client.get(f"{LIST_URL}/municipalities"), 401, "not_authenticated")


class TestDetail:
    def test_returns_every_column(self, admin, cliente):
        resp = admin.get(_url(cliente))
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        assert resp.get_json() == {
            "id": cliente, "name": "GUTIÉRREZ PÉREZ", "type": "CLIENTE", "document_type": "CÉDULA",
            "document_number": "1144556677", "document_relation": "DUEÑO", "phone": "3001112233",
            "email": "g@correo.com", "address": "CALLE 1", "neighborhood": "CENTRO", "municipality": "CALI",
            "parent": None, "members": [],
            "billing": {"name": "GUTIÉRREZ PÉREZ", "document_type": "CÉDULA", "document_number": "1144556677"},
        }

    def test_unknown_id_is_404(self, admin):
        _assert_error(admin.get(_url(999999)), 404, "not_found")


class TestUpdate:
    def test_changes_only_the_fields_sent(self, admin, db_conn, cliente):
        before = _stored(db_conn, cliente)
        resp = _patch(admin, cliente, {"phone": " 300 765 4321 "})
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert set(body) == CUSTOMER_KEYS
        assert body["phone"] == "3007654321"
        after = _stored(db_conn, cliente)
        assert after.phone == "3007654321"
        assert {**vars(after), "phone": before.phone} == vars(before)
        assert {key: body[key] for key in EDITED_KEYS} == {key: vars(after)[key] for key in EDITED_KEYS}

    def test_a_field_that_was_not_changed_never_blocks_the_save(self, admin, db_conn):
        customer_id = customers_repository.resolve_or_create_customer(db_conn, "VIEJO", phone="304")
        assert _patch(admin, customer_id, {"phone": "304", "email": "A@B.com"}).get_json()["email"] == "a@b.com"
        assert _stored(db_conn, customer_id).phone == "304"

    def test_values_in_another_format_are_refused_under_their_field(self, admin, cliente):
        body = {"document_number": "12", "phone": "300", "email": "ana", "municipality": "PALMRA"}
        error = _assert_error(_patch(admin, cliente, body), 400, "invalid_fields")
        assert set(error["fields"]) == set(body)

    def test_a_new_name_is_copied_to_the_orders(self, admin, db_conn, cliente):
        order_id = _order(db_conn, requested_by="GUTIÉRREZ PÉREZ")
        db_conn.execute("UPDATE production_orders SET customer_id = %s WHERE id = %s", (cliente, order_id))
        db_conn.commit()
        assert _patch(admin, cliente, {"name": "ANA GUTIÉRREZ"}).status_code == 200
        row = db_conn.execute("SELECT requested_by FROM production_orders WHERE id = %s", (order_id,)).fetchone()
        assert row["requested_by"] == "ANA GUTIÉRREZ"

    def test_null_or_blank_clears_a_field(self, admin, db_conn, cliente):
        assert _patch(admin, cliente, {"email": None, "phone": "  "}).status_code == 200
        after = _stored(db_conn, cliente)
        assert (after.email, after.phone) == (None, None)

    def test_switching_to_empresa_clears_the_person_fields(self, admin, db_conn, cliente):
        body = _patch(admin, cliente, {"type": "EMPRESA"}).get_json()
        assert body["type"] == "EMPRESA"
        for key in ("document_relation", "address", "neighborhood", "municipality"):
            assert body[key] is None
        after = _stored(db_conn, cliente)
        assert (after.document_relation, after.address, after.neighborhood, after.municipality) == (
            None, None, None, None,
        )
        assert after.document_number == "1144556677"

    def test_switching_to_gestor_keeps_the_address_but_not_the_relation(self, admin, db_conn, cliente):
        body = _patch(admin, cliente, {"type": "gestor"}).get_json()
        assert body["type"] == "GESTOR"
        assert body["document_relation"] is None
        assert body["address"] == "CALLE 1"

    def test_canonicalizes_the_name_and_vocabularies(self, admin, db_conn, cliente):
        body = _patch(admin, cliente, {"name": "  pto de venta ", "document_type": "cedula"}).get_json()
        assert body["name"] == "PTO.V"
        assert body["document_type"] == "CÉDULA"
        assert _stored(db_conn, cliente).name == "PTO.V"

    def test_blank_name_is_400_invalid_fields(self, admin, db_conn, cliente):
        error = _assert_error(_patch(admin, cliente, {"name": "  "}), 400, "invalid_fields")
        assert error["fields"] == {"name": "El nombre no puede quedar vacío."}
        assert _stored(db_conn, cliente).name == "GUTIÉRREZ PÉREZ"

    def test_every_bad_field_is_reported(self, admin, db_conn, cliente):
        error = _assert_error(_patch(admin, cliente, {"type": "X", "document_type": "Y"}), 400, "invalid_fields")
        assert set(error["fields"]) == {"type", "document_type"}
        assert all("Elige" in message for message in error["fields"].values())
        assert _stored(db_conn, cliente).type == "CLIENTE"

    def test_clearing_the_type_of_a_customer_with_a_number_is_400(self, admin, db_conn, cliente):
        before = _stored(db_conn, cliente)
        error = _assert_error(_patch(admin, cliente, {"document_type": None}), 400, "invalid_fields")
        assert set(error["fields"]) == {"document_type"}
        assert error["fields"]["document_type"] == "Elige el tipo de documento para este número."
        assert vars(_stored(db_conn, cliente)) == vars(before)

    @pytest.mark.parametrize("body", [{"nombre": "a"}, {"phone": 3}, ["phone"], "texto"])
    def test_bad_body_is_400_invalid_body(self, admin, db_conn, cliente, body):
        _assert_error(_patch(admin, cliente, body), 400, "invalid_body")
        assert _stored(db_conn, cliente).phone == "3001112233"

    def test_non_json_body_is_400_invalid_body(self, admin, cliente):
        resp = admin.patch(_url(cliente), data="phone=300", content_type="application/x-www-form-urlencoded",
                           headers=XHR)
        _assert_error(resp, 400, "invalid_body")

    def test_another_customers_name_is_409(self, admin, db_conn, cliente):
        customers_repository.resolve_or_create_customer(db_conn, "MUVA GRANADA")
        error = _assert_error(_patch(admin, cliente, {"name": "muva granada"}), 409, "customer_name_exists")
        assert error["message"] == "Ya existe otro cliente con el nombre 'MUVA GRANADA'."
        assert _stored(db_conn, cliente).name == "GUTIÉRREZ PÉREZ"

    def test_unknown_id_is_404(self, admin):
        _assert_error(_patch(admin, 999999, {"phone": "300"}), 404, "not_found")

    def test_without_x_requested_with_is_403_and_changes_nothing(self, admin, db_conn, cliente):
        _assert_error(_patch(admin, cliente, {"phone": "300"}, headers={}), 403, "missing_requested_with")
        assert _stored(db_conn, cliente).phone == "3001112233"


class TestOwnershipCards:
    def test_lists_the_customers_cards_by_id(self, admin, db_conn, cliente):
        first = customers_repository.create_ownership_card(
            db_conn, cliente, transit_license="LIC-2", plate_number="XYZ987",
        )
        second = customers_repository.create_ownership_card(
            db_conn, cliente, transit_license="LIC-77", plate_number="ABC123", vehicle_type="CARRO PARTICULAR",
            registered_in="MEDELLÍN", vehicle_brand="MAZDA",
        )
        other = customers_repository.resolve_or_create_customer(db_conn, "OTRO", type="CLIENTE")
        customers_repository.create_ownership_card(db_conn, other, transit_license="LIC-9", plate_number="QQQ111")
        resp = admin.get(_cards_url(cliente))
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        items = resp.get_json()["items"]
        assert [item["id"] for item in items] == [first, second]
        assert items[1] == {
            "id": second, "transit_license": "LIC-77", "plate_number": "ABC123", "engine_number": None,
            "chassis_number": None, "vehicle_type": "CARRO PARTICULAR", "registered_in": "MEDELLÍN",
            "vehicle_brand": "MAZDA",
        }

    def test_customer_without_cards_is_an_empty_list(self, admin, db_conn):
        customer_id = customers_repository.resolve_or_create_customer(db_conn, "SIN TARJETAS", type="EMPRESA")
        resp = admin.get(_cards_url(customer_id))
        assert resp.status_code == 200
        assert resp.get_json() == {"items": []}

    def test_unknown_customer_is_404(self, admin):
        _assert_error(admin.get(_cards_url(999999)), 404, "not_found")


class TestAccess:
    def _requests(self, client, customer_id: int):
        return {
            "list": client.get(LIST_URL),
            "detail": client.get(_url(customer_id)),
            "patch": _patch(client, customer_id, {"phone": "300"}),
            "cards": client.get(_cards_url(customer_id)),
        }

    def test_without_a_token_every_endpoint_is_401(self, client, db_conn, cliente):
        for resp in self._requests(client, cliente).values():
            _assert_error(resp, 401, "not_authenticated")

    def test_production_gets_403_everywhere(self, production, db_conn, cliente):
        for resp in self._requests(production, cliente).values():
            _assert_error(resp, 403, "forbidden")
        assert _stored(db_conn, cliente).phone == "3001112233"

    def test_point_of_sale_reads_but_cannot_edit(self, point_of_sale, db_conn, cliente):
        responses = self._requests(point_of_sale, cliente)
        for name in ("list", "detail", "cards"):
            assert responses[name].status_code == 200
        _assert_error(responses["patch"], 403, "forbidden")
        assert _stored(db_conn, cliente).phone == "3001112233"
