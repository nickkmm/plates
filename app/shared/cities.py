from __future__ import annotations

import re

from app.shared.municipalities import DEPARTMENTS, MUNICIPALITIES
from app.shared.normalize_text import fold

NATIONWIDE = "COLOMBIA"
EXTRA_PLACES = ("COSTA RICA", "LA HORMIGA", "ROZO")
CITIES = tuple(sorted({NATIONWIDE, *EXTRA_PLACES, *MUNICIPALITIES}, key=fold))
MUNICIPALITY_CHOICES = tuple(city for city in CITIES if city != NATIONWIDE)

MSG_CITY_UNKNOWN = "Esa ciudad no está en la lista. Escribe las primeras letras y elígela."

_ALIASES = {
    "SANTIAGO DE CALI": "CALI",
    "GUADALAJARA DE BUGA": "BUGA",
    "BUGG": "BUGA",
    "CARTAGENA DE INDIAS": "CARTAGENA",
    "BOGOTA DC": "BOGOTÁ",
    "SAN JOSE DE CUCUTA": "CÚCUTA",
    "PIENDAMO TUNIA": "PIENDAMÓ",
    "SOTARA PAISPAMBA": "SOTARÁ",
    "VILLA DE SAN DIEGO DE UBATE": "UBATÉ",
    "SAN SEBASTIAN DE MARIQUITA": "MARIQUITA",
    "PAUJIL": "EL PAUJÍL",
    "CALERA": "LA CALERA",
    "CERRITO VALLE": "EL CERRITO",
    "CERRITO VALLE DEL CAUCA": "EL CERRITO",
    "PTO TEJADA": "PUERTO TEJADA",
    "PTO ASIS": "PUERTO ASÍS",
    "B BERMEJA": "BARRANCABERMEJA",
    "V VICENCIO": "VILLAVICENCIO",
    "S QUILICHAO": "SANTANDER DE QUILICHAO",
    "S ROSA CABAL": "SANTA ROSA DE CABAL",
    "STA ROSA DE CABAL": "SANTA ROSA DE CABAL",
    "STA MARTA": "SANTA MARTA",
    "STA MARTHA": "SANTA MARTA",
    "LA UNION V": "LA UNIÓN",
    "NARINO NARINO": "NARIÑO",
    "MANIZALEZ": "MANIZALES",
    "FLRENCIA": "FLORENCIA",
    "ARRANQUILL": "BARRANQUILLA",
    "UCARAMANG": "BUCARAMANGA",
    "BUCARAMNGA": "BUCARAMANGA",
    "ILLAVICENCI": "VILLAVICENCIO",
    "A DORAD": "LA DORADA",
    "A HORMIG": "LA HORMIGA",
    "ANDELARI": "CANDELARIA",
    "ARACATCA": "ARACATACA",
    "CHOCONT": "CHOCONTÁ",
    "CIRCACIA": "CIRCASIA",
    "EMBIGADO": "ENVIGADO",
    "PALAMIRA": "PALMIRA",
    "76520000": "PALMIRA",
    "PERIRA": "PEREIRA",
    "RCAUTER": "RICAURTE",
    "RICAUTE": "RICAURTE",
    "YAQUANQUER": "YACUANQUER",
}

_NOT_ALPHANUMERIC = re.compile(r"[^A-Z0-9]+")
_TRANSIT_OFFICE = re.compile(r"^(SECRETARIA|SEC|STRIA|INSPECCION|INSP|TRANSITO|MCPAL|MUNICIPIO)\b")


def _words(value: str) -> list[str]:
    return _NOT_ALPHANUMERIC.sub(" ", fold(value)).split()


def _key(words: list[str]) -> str:
    return "".join(words)


_BY_KEY = {_key(_words(city)): city for city in CITIES}
_BY_KEY |= {_key(_words(alias)): city for alias, city in _ALIASES.items()}
_DEPARTMENT_WORDS = sorted((_words(name) for name in (*DEPARTMENTS, "VALLE")), key=len, reverse=True)


def _without_department(words: list[str]) -> list[str]:
    for department in _DEPARTMENT_WORDS:
        if len(words) > len(department) and words[-len(department):] == department:
            return words[:-len(department)]
    return words


def _city_after_office(words: list[str]) -> str | None:
    if not _TRANSIT_OFFICE.match(" ".join(words)):
        return None
    for start in range(1, len(words)):
        city = _BY_KEY.get(_key(words[start:]))
        if city:
            return city
    return None


def find_city(value: str | None) -> str | None:
    words = _words(value or "")
    if not words:
        return None
    place = _without_department(words)
    return _BY_KEY.get(_key(words)) or _BY_KEY.get(_key(place)) or _city_after_office(words) or _city_after_office(place)


def require_city(value: str | None) -> str | None:
    if not (value or "").strip():
        return None
    city = find_city(value)
    if city is None:
        raise ValueError(MSG_CITY_UNKNOWN)
    return city


def cities_by_use(used: list[str]) -> list[str]:
    known = [city for city in used if city in _KNOWN]
    return list(dict.fromkeys([*known, *CITIES]))


_KNOWN = frozenset(CITIES)
