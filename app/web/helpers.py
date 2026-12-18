"""Small helpers of the Jinja pages: the templates' peso format. The order
rules (header, lines, customer fields) live in app/orders/service.py, the
drafts in app/orders/drafts.py.
"""

from __future__ import annotations

from decimal import Decimal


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
