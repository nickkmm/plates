from __future__ import annotations

import re

_PARTS = re.compile(r"([A-Z]*)(\d+)([A-Z]*)")
_MOTO_NUMBERS_PER_SERIES = 99

MSG_RANGE_REVERSED = "La última placa del rango debe ir después de la primera."
MSG_RANGE_SERIES = "Las dos placas del rango deben terminar en las mismas letras. Divide el rango en varias líneas."


class PlateRangeError(ValueError):
    pass


def _series_index(letters: str) -> int:
    index = 0
    for letter in letters:
        index = index * 26 + ord(letter) - ord("A")
    return index


def count_range(plate_type: str, first: str, last: str) -> int:
    first_parts, last_parts = _PARTS.fullmatch(first), _PARTS.fullmatch(last)
    if first_parts is None or last_parts is None or first_parts[3] != last_parts[3]:
        raise PlateRangeError(MSG_RANGE_SERIES)
    numbers_per_series = _MOTO_NUMBERS_PER_SERIES if plate_type == "MOTO PARTICULAR" else 10 ** len(first_parts[2])
    series = _series_index(last_parts[1]) - _series_index(first_parts[1])
    count = series * numbers_per_series + int(last_parts[2]) - int(first_parts[2]) + 1
    if count < 1:
        raise PlateRangeError(MSG_RANGE_REVERSED)
    return count
