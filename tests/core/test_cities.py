from __future__ import annotations

import pytest

from app.shared.cities import CITIES, MSG_CITY_UNKNOWN, NATIONWIDE, cities_by_use, find_city, require_city


@pytest.mark.parametrize(("typed", "city"), [
    ("tulua", "TULUÁ"),
    ("  Tuluá ", "TULUÁ"),
    ("PTO. TEJADA", "PUERTO TEJADA"),
    ("PTO, TEJADA", "PUERTO TEJADA"),
    ("Santiago de Cali", "CALI"),
    ("Bogotá, D.C.", "BOGOTÁ"),
    ("Palmira - Valle", "PALMIRA"),
    ("El cerrito valle del cauca", "EL CERRITO"),
    ("Cerrito valle", "EL CERRITO"),
    ("Puerto asís  putumayo", "PUERTO ASÍS"),
    ("STRIA TTOYTTE FLORIDA", "FLORIDA"),
    ("SECRETARIA DE MOVILIDAD MUNICIPAL DE CHIA", "CHÍA"),
    ("rozo", "ROZO"),
    ("colombia", NATIONWIDE),
])
def test_finds_the_one_spelling_of_a_city(typed: str, city: str):
    assert find_city(typed) == city


@pytest.mark.parametrize("typed", ["1", "GARANTIA", "ABC12D", "REMOLQUE", "PROCEBRO", "Valle del Cauca", "TRANSITO"])
def test_rejects_what_is_not_in_the_list(typed: str):
    assert find_city(typed) is None
    with pytest.raises(ValueError, match="no está en la lista"):
        require_city(typed)


@pytest.mark.parametrize("typed", [None, "", "  "])
def test_a_blank_city_is_none(typed: str | None):
    assert require_city(typed) is None


def test_every_city_is_its_own_canonical_form():
    assert [city for city in CITIES if find_city(city) != city] == []


def test_suggestions_put_the_used_cities_first_and_drop_unknown_ones():
    suggestions = cities_by_use(["PALMIRA", "GARANTIA", "CALI"])
    assert suggestions[:2] == ["PALMIRA", "CALI"]
    assert len(suggestions) == len(CITIES)
    assert MSG_CITY_UNKNOWN
