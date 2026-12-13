"""The pricing rules: which plate types have a price and what a valid price is.

The JSON API (app/pricing/api.py), which the Next.js /prices screen edits
through, uses them; the SQL is app/pricing/repository.py. Nothing here
commits; the caller does (see app/shared/db.py).
"""

from __future__ import annotations

import json
from decimal import Decimal

import psycopg
from psycopg.rows import DictRow

from app.pricing import repository
from app.pricing.repository import PriceRow
from app.shared.normalize import PLATE_TYPES

MSG_PRICE_REQUIRED = "El precio no puede estar vacío."
MSG_PRICE_NOT_POSITIVE = "El precio tiene que ser mayor que cero."
MSG_PRICE_TOO_HIGH = "El precio es demasiado alto."
# plate_type_prices.unit_price is NUMERIC(12,2): at most 10 digits of pesos.
MAX_UNIT_PRICE = 9_999_999_999


class PlateTypeNotFoundError(LookupError):
    """The plate type is not a PLATE_TYPES value."""


class PriceValidationError(ValueError):
    """The price is not valid; `fields` maps unit_price to its Spanish message."""

    def __init__(self, fields: dict[str, str]) -> None:
        super().__init__(", ".join(sorted(fields)))
        self.fields = fields


def _invalid_price_message(raw: object) -> str:
    """"'<value>' no es un precio válido.", the value as it was sent: a string
    as typed, anything else as its JSON text (1.5, true)."""
    text = raw if isinstance(raw, str) else json.dumps(raw, ensure_ascii=False)
    return f"'{text}' no es un precio válido."


def parse_unit_price(raw: object) -> int:
    """The price of a JSON body as whole pesos. Only a JSON integer is a
    price (a bool is not, though Python counts it as an int); raises
    PriceValidationError with the unit_price message otherwise."""
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        message = MSG_PRICE_REQUIRED
    elif isinstance(raw, bool) or not isinstance(raw, int):
        message = _invalid_price_message(raw)
    elif raw <= 0:
        message = MSG_PRICE_NOT_POSITIVE
    elif raw > MAX_UNIT_PRICE:
        message = MSG_PRICE_TOO_HIGH
    else:
        return raw
    raise PriceValidationError({"unit_price": message})


def list_prices(conn: psycopg.Connection[DictRow]) -> list[PriceRow]:
    """One row per PLATE_TYPES entry, in that order; "sin tarifa" is a row of nulls."""
    return repository.price_list(conn)


def update_price(
    conn: psycopg.Connection[DictRow], plate_type: str, raw_unit_price: object, updated_by: str | None,
) -> PriceRow:
    """Set the suggested price of `plate_type` from the raw JSON value and
    return its row. Raises PlateTypeNotFoundError for a type outside
    PLATE_TYPES, PriceValidationError for a bad price."""
    if plate_type not in PLATE_TYPES:
        raise PlateTypeNotFoundError(plate_type)
    unit_price = parse_unit_price(raw_unit_price)
    repository.set_price(conn, plate_type, Decimal(unit_price), updated_by)
    return next(row for row in repository.price_list(conn) if row.plate_type == plate_type)
