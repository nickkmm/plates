"""Unit tests for the Alistamiento validation of app/inventory/service.py. No database."""

from __future__ import annotations

from datetime import date

import pytest

from app.inventory import service
from app.shared.normalize import INVENTORY_CATEGORIES


def test_a_full_body_is_an_alistamiento():
    parsed = service.parse_blank_preparation(
        {"category": "PÚBLICO", "quantity": 40, "prep_date": "2026-03-01", "prepared_by": " GILMER "},
    )
    assert parsed == service.BlankPreparation(
        category="PÚBLICO", quantity=40, prep_date=date(2026, 3, 1), prepared_by="GILMER",
    )


@pytest.mark.parametrize("extra", [{}, {"prep_date": None, "prepared_by": None}, {"prep_date": " ", "prepared_by": ""}])
def test_date_and_name_are_optional(extra):
    parsed = service.parse_blank_preparation({"category": "CARRO PARTICULAR", "quantity": 1, **extra})
    assert parsed.prep_date is None
    assert parsed.prepared_by is None


@pytest.mark.parametrize("quantity", [1, service.MAX_QUANTITY])
def test_the_quantity_bounds_are_valid(quantity):
    assert service.parse_blank_preparation({"category": "PÚBLICO", "quantity": quantity}).quantity == quantity


@pytest.mark.parametrize(
    ("change", "fields"),
    [
        ({"category": None}, {"category": service.MSG_CATEGORY_REQUIRED}),
        ({"category": " "}, {"category": service.MSG_CATEGORY_REQUIRED}),
        ({"category": "REMOLQUE"}, {"category": service.MSG_CATEGORY_UNKNOWN}),
        ({"category": " PÚBLICO"}, {"category": service.MSG_CATEGORY_UNKNOWN}),
        ({"category": ["PÚBLICO"]}, {"category": service.MSG_CATEGORY_UNKNOWN}),
        ({"quantity": None}, {"quantity": service.MSG_QUANTITY_REQUIRED}),
        ({"quantity": ""}, {"quantity": service.MSG_QUANTITY_NOT_INTEGER}),
        ({"quantity": "5"}, {"quantity": service.MSG_QUANTITY_NOT_INTEGER}),
        ({"quantity": 5.0}, {"quantity": service.MSG_QUANTITY_NOT_INTEGER}),
        ({"quantity": False}, {"quantity": service.MSG_QUANTITY_NOT_INTEGER}),
        ({"quantity": 0}, {"quantity": service.MSG_QUANTITY_NOT_POSITIVE}),
        ({"quantity": service.MAX_QUANTITY + 1}, {"quantity": service.MSG_QUANTITY_TOO_HIGH}),
        ({"prep_date": "2026-13-01"}, {"prep_date": service.MSG_PREP_DATE_INVALID}),
        ({"prep_date": "2026-1-1"}, {"prep_date": service.MSG_PREP_DATE_INVALID}),
        ({"prep_date": "2026-01-01T00:00"}, {"prep_date": service.MSG_PREP_DATE_INVALID}),
        ({"prep_date": True}, {"prep_date": service.MSG_PREP_DATE_INVALID}),
        ({"prepared_by": "x" * 101}, {"prepared_by": service.MSG_PREPARED_BY_TOO_LONG}),
    ],
)
def test_a_bad_field_is_reported(change, fields):
    with pytest.raises(service.BlankPreparationValidationError) as exc_info:
        service.parse_blank_preparation({"category": "PÚBLICO", "quantity": 5, **change})
    assert exc_info.value.fields == fields


def test_a_bad_body_is_refused_before_any_query():
    with pytest.raises(service.BlankPreparationValidationError):
        service.create_blank_preparation(None, {"category": "PÚBLICO"})  # type: ignore[arg-type]


def test_every_category_has_a_low_stock_threshold():
    assert service.LOW_STOCK_THRESHOLDS == dict.fromkeys(INVENTORY_CATEGORIES, 50)


@pytest.mark.parametrize(("available", "low"), [(-3, True), (0, True), (49, True), (50, False), (51, False)])
def test_the_stock_is_low_strictly_under_its_threshold(available, low):
    assert service.BlankStock(category="PÚBLICO", available=available, threshold=50).is_low is low
