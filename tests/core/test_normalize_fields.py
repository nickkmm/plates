from __future__ import annotations

import pytest

from app.shared.normalize_fields import (
    normalize_client_order_number,
    normalize_document_number,
    normalize_email,
    normalize_order_number,
    normalize_phone,
    normalize_receipt_number,
    normalize_vehicle_code,
)


@pytest.mark.parametrize(("typed", "stored"), [
    (" 4235 ", "4235"), ("NT 100", "100"), ("PEDIDO4232", "4232"), ("PEDIDO #8", "8"), ("4032/", "4032"),
    ("|4314", "4314"), ("4235/4236", "4235-4236"), ("4104 - 4105", "4104-4105"), ("N.º 12", "12"),
])
def test_order_number(typed: str, stored: str):
    assert normalize_order_number(typed) == stored


@pytest.mark.parametrize("typed", [None, "", "//", "PEDIDO", "900123456", "4236-4235", "42A5", "0"])
def test_bad_order_number(typed: str | None):
    with pytest.raises(ValueError):
        normalize_order_number(typed)


@pytest.mark.parametrize(("document_type", "typed", "stored"), [
    ("NIT", "900.123.456-8", "900123456-8"),
    ("NIT", "9001234568", "900123456-8"),
    ("NIT", "900123456", "900123456-8"),
    ("NIT", "900123456  8", "900123456-8"),
    ("NIT", "1.000.000.001", "1000000001-9"),
    ("CÉDULA", "1.000.000.001", "1000000001"),
    ("CÉDULA", "10.000.001-4", "10000001"),
    ("CÉDULA DE EXTRANJERÍA", " ab 123.456 ", "AB123456"),
    ("NIT", " ", None),
])
def test_document_number(document_type: str, typed: str, stored: str | None):
    assert normalize_document_number(document_type, typed) == stored


@pytest.mark.parametrize(("document_type", "typed"), [
    ("NIT", "900123456-2"), ("NIT", "123"), ("CÉDULA", "222"), ("CÉDULA", "100000000001"), ("CÉDULA", "AB12345"),
])
def test_bad_document_number(document_type: str, typed: str):
    with pytest.raises(ValueError):
        normalize_document_number(document_type, typed)


@pytest.mark.parametrize(("typed", "stored"), [
    ("300 123 4567", "3001234567"), ("+57 300 1234567", "3001234567"), ("(602) 272-9999", "6022729999"),
    ("(602) 3001234567", "3001234567"), ("+1 305 555 0100", "+13055550100"), ("", None),
])
def test_phone(typed: str, stored: str | None):
    assert normalize_phone(typed) == stored


@pytest.mark.parametrize("typed", ["304", "30012345", "(602) 30012345", "9001234567"])
def test_bad_phone(typed: str):
    with pytest.raises(ValueError):
        normalize_phone(typed)


def test_email():
    assert normalize_email(" Ana@Correo.COM ") == "ana@correo.com"
    with pytest.raises(ValueError):
        normalize_email("ana@correo")


def test_codes():
    assert normalize_vehicle_code("ЕЗН4Е000001") == "E3H4E000001"
    assert normalize_receipt_number("rc 1001") == "RC-1001"
    assert normalize_client_order_number("orden de compra n°100") == "ORDEN DE COMPRA N° 100"
