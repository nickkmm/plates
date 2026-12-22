"""The inventory rules: the stock overview and what a valid Alistamiento
(blank preparation) is.

The JSON API (app/inventory/api.py), which the Next.js /inventory screen
reads and writes through, uses them; the SQL is app/inventory/repository.py.
Nothing here commits; the caller does (see app/shared/db.py).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date

import psycopg
from psycopg.rows import DictRow

from app.inventory import repository
from app.shared.normalize import INVENTORY_CATEGORIES
from app.shared.normalize_text import upper_text

MSG_CATEGORY_REQUIRED = "Elige la categoría."
MSG_CATEGORY_UNKNOWN = "Elige una categoría de la lista."
MSG_QUANTITY_REQUIRED = "Escribe la cantidad."
MSG_QUANTITY_NOT_INTEGER = "La cantidad tiene que ser un número entero."
MSG_QUANTITY_NOT_POSITIVE = "La cantidad tiene que ser mayor que cero."
MSG_QUANTITY_TOO_HIGH = "La cantidad es demasiado alta."
MSG_PREP_DATE_INVALID = "Escribe una fecha válida."
MSG_PREPARED_BY_TOO_LONG = "El nombre es demasiado largo."
# A guard on bad input, far above a real batch: the INTEGER sums of
# recalc_inventory would overflow long before the column itself.
MAX_QUANTITY = 100_000
MAX_PREPARED_BY_LENGTH = 100
RECENT_LIMIT = 20
# The stock of each lámina category under which it is low (strictly less than).
LOW_STOCK_THRESHOLDS = dict.fromkeys(INVENTORY_CATEGORIES, 50)

_ISO_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")


class BlankPreparationValidationError(ValueError):
    """The Alistamiento is not valid; `fields` maps each bad field to its Spanish message."""

    def __init__(self, fields: dict[str, str]) -> None:
        super().__init__(", ".join(sorted(fields)))
        self.fields = fields


@dataclass(frozen=True)
class Overview:
    items: list[dict]
    ornamental_count: int
    categories: list[str]
    recent_blank_preparations: list[DictRow]


@dataclass(frozen=True)
class BlankStock:
    """One lámina category's stock against its low-stock threshold."""

    category: str
    available: int
    threshold: int

    @property
    def is_low(self) -> bool:
        return self.available < self.threshold


@dataclass(frozen=True)
class BlankPreparation:
    category: str
    quantity: int
    prep_date: date | None
    prepared_by: str | None


def _category_error(raw: object) -> str | None:
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        return MSG_CATEGORY_REQUIRED
    if not isinstance(raw, str) or raw not in INVENTORY_CATEGORIES:
        return MSG_CATEGORY_UNKNOWN
    return None


def _quantity_error(raw: object) -> str | None:
    """Only a JSON integer is a quantity (a bool is not, though Python counts
    it as an int, and neither is a numeric string)."""
    if raw is None:
        return MSG_QUANTITY_REQUIRED
    if isinstance(raw, bool) or not isinstance(raw, int):
        return MSG_QUANTITY_NOT_INTEGER
    if raw < 1:
        return MSG_QUANTITY_NOT_POSITIVE
    if raw > MAX_QUANTITY:
        return MSG_QUANTITY_TOO_HIGH
    return None


def _parse_prep_date(raw: object) -> date | None:
    """None for null or blank; raises ValueError for anything but a real YYYY-MM-DD date."""
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        return None
    if not isinstance(raw, str) or not _ISO_DATE.fullmatch(raw):
        raise ValueError(raw)
    return date.fromisoformat(raw)


def parse_blank_preparation(body: dict) -> BlankPreparation:
    """The Alistamiento of a JSON body whose keys are already known to be
    among category, quantity, prep_date and prepared_by (a string or null).
    Raises BlankPreparationValidationError with every bad field at once."""
    fields: dict[str, str] = {}
    category, quantity = body.get("category"), body.get("quantity")
    if message := _category_error(category):
        fields["category"] = message
    if message := _quantity_error(quantity):
        fields["quantity"] = message
    prep_date = None
    try:
        prep_date = _parse_prep_date(body.get("prep_date"))
    except ValueError:
        fields["prep_date"] = MSG_PREP_DATE_INVALID
    prepared_by = upper_text(body.get("prepared_by"))
    if prepared_by is not None and len(prepared_by) > MAX_PREPARED_BY_LENGTH:
        fields["prepared_by"] = MSG_PREPARED_BY_TOO_LONG
    if fields:
        raise BlankPreparationValidationError(fields)
    assert isinstance(category, str) and isinstance(quantity, int)
    return BlankPreparation(category=category, quantity=quantity, prep_date=prep_date, prepared_by=prepared_by)


def inventory_overview(conn: psycopg.Connection[DictRow]) -> Overview:
    """What GET /api/inventory answers, from the stored stock as is."""
    return Overview(
        items=repository.inventory_view(conn),
        ornamental_count=repository.ornamental_count(conn),
        categories=list(INVENTORY_CATEGORIES),
        recent_blank_preparations=repository.recent_blank_preparations(conn, RECENT_LIMIT),
    )


def blank_stock(conn: psycopg.Connection[DictRow]) -> list[BlankStock]:
    """The stock of each lámina category (negative as is) and its threshold."""
    return [
        BlankStock(category=row["category"], available=row["available"], threshold=LOW_STOCK_THRESHOLDS[row["category"]])
        for row in repository.inventory_view(conn)
    ]


def create_blank_preparation(conn: psycopg.Connection[DictRow], body: dict) -> DictRow:
    """Validate and store one Alistamiento, recalculate the stock in the same
    transaction and return the stored row. Raises BlankPreparationValidationError."""
    preparation = parse_blank_preparation(body)
    row = repository.insert_blank_preparation(
        conn,
        prep_date=preparation.prep_date,
        category=preparation.category,
        quantity=preparation.quantity,
        prepared_by=preparation.prepared_by,
    )
    repository.recalc_inventory(conn)
    return row
