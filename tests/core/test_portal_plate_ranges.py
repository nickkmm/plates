from __future__ import annotations

import pytest

from app.orders.pdf_extract import ParsedLine
from app.portal import service
from app.portal.plate_ranges import MSG_RANGE_REVERSED, MSG_RANGE_SERIES, PlateRangeError, count_range


@pytest.mark.parametrize(("plate_type", "first", "last", "count"), [
    ("CARRO PARTICULAR", "AAA000", "AAA099", 100),
    ("CARRO PARTICULAR", "LZP111", "LZP120", 10),
    ("CARRO PÚBLICO", "AAA990", "AAB009", 20),
    ("CARRO PARTICULAR", "ABC123", "ABC123", 1),
    ("MOTO CARRO PARTICULAR", "109AIA", "156AIA", 48),
    ("MOTO PARTICULAR", "OVP01I", "OVY99I", 990),
    ("MOTO PARTICULAR", "QQZ01I", "QRC99I", 396),
    ("MOTO PARTICULAR", "TKU01I", "TLB99I", 792),
    ("MOTO PARTICULAR", "KWD10", "KWD19", 10),
    ("REMOLQUE", "R12345", "R12353", 9),
])
def test_counts_the_numbers_of_a_range(plate_type, first, last, count):
    assert count_range(plate_type, first, last) == count


@pytest.mark.parametrize(("plate_type", "first", "last", "message"), [
    ("CARRO PARTICULAR", "AAA099", "AAA000", MSG_RANGE_REVERSED),
    ("CARRO PARTICULAR", "AAB000", "AAA999", MSG_RANGE_REVERSED),
    ("MOTO PARTICULAR", "AAA01A", "AAA99B", MSG_RANGE_SERIES),
    ("MOTO PARTICULAR", "AAA01", "AAA99B", MSG_RANGE_SERIES),
    ("MOTO CARRO PÚBLICO", "100AIA", "110AIB", MSG_RANGE_SERIES),
])
def test_refuses_a_range_it_cannot_count(plate_type, first, last, message):
    with pytest.raises(PlateRangeError, match=message):
        count_range(plate_type, first, last)


def _range(plate_type: str, first: str, last: str, quantity: int) -> ParsedLine:
    return ParsedLine(
        line_type="rango", plate_type=plate_type, plate_number=first, plate_to=last, quantity=quantity, city="CALI",
    )


@pytest.mark.parametrize(("plate_type", "first", "last", "quantity"), [
    ("CARRO PARTICULAR", "LZP111", "LZP120", 10),
    ("CARRO PARTICULAR", "LZP111", "LZP120", 20),
    ("MOTO PARTICULAR", "OVP01I", "OVY99I", 990),
])
def test_clean_line_accepts_one_or_two_plates_per_car_and_one_per_other_vehicle(plate_type, first, last, quantity):
    assert service.clean_line(_range(plate_type, first, last, quantity)).quantity == quantity


@pytest.mark.parametrize(("line", "fields"), [
    (
        _range("CARRO PARTICULAR", "LZP111", "LZP120", 7),
        {"quantity": "La cantidad del rango LZP111 a LZP120 debe ser 10 o 20."},
    ),
    (
        _range("MOTO PARTICULAR", "ABC01D", "ABC10D", 20),
        {"quantity": "La cantidad del rango ABC01D a ABC10D debe ser 10."},
    ),
    (
        _range("CARRO PARTICULAR", "AAA000", "AAA599", 1),
        {"quantity": "La cantidad del rango AAA000 a AAA599 debe ser 600."},
    ),
    (_range("CARRO PARTICULAR", "LZP120", "LZP111", 10), {"plate_to": MSG_RANGE_REVERSED}),
    (
        _range("CARRO PARTICULAR", "AAA000", "AAA999", 999),
        {"plate_to": "El rango tiene 1000 placas y el máximo por línea es 999. Divide el rango en varias líneas."},
    ),
])
def test_clean_line_refuses_a_quantity_that_does_not_match_the_range(line, fields):
    with pytest.raises(service.PedidoValidationError) as error:
        service.clean_line(line)
    assert error.value.fields == fields
