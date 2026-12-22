"""Unit tests for the customer rules in app/customers/service.py that need no
database (the rest is covered through tests/api/test_customers_api.py and
tests/web/test_customers.py)."""

from __future__ import annotations

import pytest

from app.customers import service
from app.customers.repository import CustomerRecord


def _record(**overrides: object) -> CustomerRecord:
    values: dict[str, object] = {
        "id": 1, "name": "GUTIÉRREZ", "type": "CLIENTE", "document_type": "CÉDULA",
        "document_number": "1144556677", "document_relation": "DUEÑO", "phone": "300", "email": None,
        "address": "CALLE 1", "neighborhood": "CENTRO", "municipality": "CALI",
    }
    values.update(overrides)
    return CustomerRecord(**values)  # type: ignore[arg-type]


PERSON = {"document_relation": "DUEÑO", "address": "CALLE 1", "neighborhood": "CENTRO", "municipality": "CALI"}


class TestApplyTypeRules:
    def test_cliente_keeps_everything(self):
        assert service.apply_type_rules({"type": "CLIENTE", **PERSON}) == {"type": "CLIENTE", **PERSON}

    def test_gestor_drops_only_the_relation(self):
        fields = service.apply_type_rules({"type": "GESTOR", **PERSON})
        assert fields == {**PERSON, "type": "GESTOR", "document_relation": None}

    @pytest.mark.parametrize("customer_type", ["EMPRESA", "TRÁNSITO", None])
    def test_other_types_drop_the_relation_and_person_fields(self, customer_type):
        fields = service.apply_type_rules({"type": customer_type, "phone": "300", **PERSON})
        assert fields == {
            "type": customer_type, "phone": "300", "document_relation": None, "address": None,
            "neighborhood": None, "municipality": None,
        }

    def test_returns_a_copy(self):
        original = {"type": "EMPRESA", **PERSON}
        service.apply_type_rules(original)
        assert original == {"type": "EMPRESA", **PERSON}


class TestSearchCustomers:
    ROWS = [
        _record(id=1, name="GUTIÉRREZ", type="CLIENTE", document_number="1144556677"),
        _record(id=2, name="MUVA GRANADA", type="EMPRESA", document_number="900123"),
        _record(id=3, name="SIN DATOS", type=None, document_number=None),
    ]

    @pytest.fixture(autouse=True)
    def _rows(self, monkeypatch):
        monkeypatch.setattr(service.repository, "list_customers", lambda conn: list(self.ROWS))
        monkeypatch.setattr(service.repository, "list_aliases", lambda conn: {})

    def _ids(self, q, customer_type=None):
        return [c.id for c in service.search_customers(None, q, customer_type)]  # type: ignore[arg-type]

    def test_blank_query_returns_everything(self):
        assert self._ids(None) == [1, 2, 3]
        assert self._ids("  ") == [1, 2, 3]

    def test_name_ignoring_case_and_accents(self):
        assert self._ids("gutierrez") == [1]
        assert self._ids("Gutiérrez") == [1]

    def test_document_number_substring(self):
        assert self._ids("4556") == [1]
        assert self._ids("900") == [2]

    def test_type_filter_is_case_and_accent_insensitive(self):
        assert self._ids(None, "empresa") == [2]
        assert self._ids("", "Cliente") == [1]
        assert self._ids(None, "") == [1, 2, 3]

    def test_unknown_type_raises(self):
        with pytest.raises(service.InvalidFilterError):
            self._ids(None, "foo")


class TestUpdateCustomerValidation:
    @pytest.fixture(autouse=True)
    def _stored(self, monkeypatch):
        monkeypatch.setattr(service.repository, "get_customer", lambda conn, customer_id: _record())

        def _never(*args, **kwargs):
            raise AssertionError("a rejected edit must not be written")

        monkeypatch.setattr(service.repository, "update_customer", _never)

    def _errors(self, changes):
        with pytest.raises(service.CustomerValidationError) as exc_info:
            service.update_customer(None, 1, changes)  # type: ignore[arg-type]
        return exc_info.value.fields

    @pytest.mark.parametrize("name", [None, "", "   "])
    def test_name_is_required(self, name):
        assert self._errors({"name": name}) == {"name": service.MSG_NAME_REQUIRED}

    def test_every_bad_vocabulary_value_is_reported(self):
        errors = self._errors({"type": "X", "document_type": "Y", "document_relation": "Z"})
        assert errors == {
            "type": service.MSG_INVALID_TYPE,
            "document_type": service.MSG_INVALID_DOCUMENT_TYPE,
            "document_relation": service.MSG_INVALID_DOCUMENT_RELATION,
        }

    def test_messages_use_tu_not_voseo(self):
        for message in (service.MSG_INVALID_TYPE, service.MSG_INVALID_DOCUMENT_TYPE,
                        service.MSG_INVALID_DOCUMENT_RELATION, service.MSG_DOCUMENT_TYPE_REQUIRED):
            assert "Elige" in message
            assert "Elegí" not in message

    def test_document_number_without_a_type_is_refused(self):
        assert self._errors({"document_type": None}) == {"document_type": service.MSG_DOCUMENT_TYPE_REQUIRED}
        assert service.MSG_DOCUMENT_TYPE_REQUIRED == "Elige el tipo de documento para este número."

    def test_invalid_type_with_a_number_keeps_the_invalid_message(self):
        assert self._errors({"document_type": "Y"}) == {"document_type": service.MSG_INVALID_DOCUMENT_TYPE}

    def test_unknown_id_raises_not_found(self, monkeypatch):
        monkeypatch.setattr(service.repository, "get_customer", lambda conn, customer_id: None)
        with pytest.raises(service.CustomerNotFoundError):
            service.update_customer(None, 1, {"phone": "300"})  # type: ignore[arg-type]


class TestUpdateCustomerWrite:
    def test_merges_cleans_applies_type_rules_and_canonicalizes(self, monkeypatch):
        written: dict[str, object] = {}
        monkeypatch.setattr(service.repository, "get_customer", lambda conn, customer_id: _record())
        monkeypatch.setattr(service.repository, "update_customer",
                            lambda conn, customer_id, **kwargs: written.update(kwargs))
        service.update_customer(None, 1, {"name": " pto de venta ", "type": "empresa", "email": "  "})  # type: ignore[arg-type]
        assert written == {
            "name": "PTO.V", "type": "EMPRESA", "document_type": "CÉDULA", "document_number": "1144556677",
            "document_relation": None, "phone": "300", "email": None, "address": None,
            "neighborhood": None, "municipality": None,
        }

    @pytest.mark.parametrize("changes", [
        {"document_number": None},
        {"document_type": None, "document_number": "  "},
    ], ids=["type_without_number", "neither"])
    def test_a_type_without_a_number_or_neither_is_fine(self, monkeypatch, changes):
        written: dict[str, object] = {}
        monkeypatch.setattr(service.repository, "get_customer", lambda conn, customer_id: _record())
        monkeypatch.setattr(service.repository, "update_customer",
                            lambda conn, customer_id, **kwargs: written.update(kwargs))
        service.update_customer(None, 1, changes)  # type: ignore[arg-type]
        assert written["document_number"] is None
        assert written["document_type"] == ("CÉDULA" if "document_type" not in changes else None)
