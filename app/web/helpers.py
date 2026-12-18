"""Small helpers of the Jinja pages: the /records routes' form options and
padding, and the templates' peso format. The order rules (header, lines,
customer fields) live in app/orders/service.py, the drafts in
app/orders/drafts.py.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from app.orders import repository as orders_repository
from app.shared.normalize import PLATE_TYPES

# Plate TYPES are what the user picks per plate (granular, 5).
FORM_PLATE_TYPES = list(PLATE_TYPES)

# The container runs in UTC; compute "today" in Colombia so the date default
# and the future-date validation use local time, not UTC.
BOGOTA = ZoneInfo("America/Bogota")


def today_iso() -> str:
    return datetime.now(BOGOTA).date().isoformat()


def _options(conn):
    return orders_repository.distinct_requested_by(conn), orders_repository.distinct_cities(conn)


def _padded(values: list[str], size: int) -> list[str]:
    """Pad a per-line field list to `size` with blanks.

    The line zips are strict=False, so a request that omits an optional per-line
    field (city) would otherwise truncate the zip and silently drop plate lines.
    """
    return values + [""] * (size - len(values))


def format_cop(value: Decimal | None) -> str:
    """Colombian peso display formatting: thousands separated by '.', no
    decimals (e.g. Decimal('1954000') -> '$1.954.000'). None -> '—', never a
    silent '$0' -- callers (unit_price is genuinely nullable: an unpriced
    plate_type) must be able to tell "no price" from "free" at a glance.
    Display only: never used for the underlying Decimal math (unit_price *
    quantity), which stays exact/unrounded wherever it's actually computed.
    """
    if value is None:
        return "—"
    return f"${value:,.0f}".replace(",", ".")
