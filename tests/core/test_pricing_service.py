"""Unit tests for the price validation of app/pricing/service.py. No database."""

from __future__ import annotations

import pytest

from app.pricing import service


@pytest.mark.parametrize("raw", [1, 95000, service.MAX_UNIT_PRICE])
def test_a_positive_integer_is_a_price(raw):
    assert service.parse_unit_price(raw) == raw


@pytest.mark.parametrize(
    ("raw", "message"),
    [
        (None, "El precio no puede estar vacío."),
        ("", "El precio no puede estar vacío."),
        ("   ", "El precio no puede estar vacío."),
        ("abc", "'abc' no es un precio válido."),
        ("95000", "'95000' no es un precio válido."),
        (1.5, "'1.5' no es un precio válido."),
        (95000.0, "'95000.0' no es un precio válido."),
        (True, "'true' no es un precio válido."),
        (False, "'false' no es un precio válido."),
        ([1], "'[1]' no es un precio válido."),
        ({"a": 1}, "'{\"a\": 1}' no es un precio válido."),
        (0, "El precio tiene que ser mayor que cero."),
        (-1, "El precio tiene que ser mayor que cero."),
        (service.MAX_UNIT_PRICE + 1, "El precio es demasiado alto."),
    ],
)
def test_anything_else_is_a_field_error(raw, message):
    with pytest.raises(service.PriceValidationError) as exc_info:
        service.parse_unit_price(raw)
    assert exc_info.value.fields == {"unit_price": message}


def test_an_unknown_plate_type_is_not_found_before_any_query():
    with pytest.raises(service.PlateTypeNotFoundError):
        service.update_price(None, "AVION", 95000, "admin")  # type: ignore[arg-type]
