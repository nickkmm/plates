"""Cuadre de caja (daily cash-reconciliation report) -- Fase 5b.

The real orchestration logic behind `/cuadre`: aggregating money already
stored on `plates`/`production_orders` into the exact buckets the manual
daily cuadre needs, plus the missing-price warning list. This has real logic
beyond CRUD (grouping, exclusion rules, the "never silently zero a missing
price" rule), so per ARCHITECTURE_AND_POS_PLAN.md's "Fase 5b" section it gets
its own service module instead of living directly in a repository module.

**Transaction contract**: `build_cash_summary` takes an already-open `conn`
and never calls commit()/rollback() -- same convention as every repository
function (see app/shared/db.py's module docstring), even though this module
is not a repository.

**Live-computed, not a saved snapshot**: no new table, no locking -- every
call just runs a query over [desde, hasta]. See the plan's "Cuadre de caja"
section for the full reasoning.

Money stays `decimal.Decimal` end to end (never mixed with float) -- both in
the aggregation and in the PDF export below.
"""

from __future__ import annotations

import io
import re
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from itertools import groupby

import psycopg
from psycopg.rows import DictRow
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.orders import service as orders_service
from app.shared.timezones import BOGOTA_TZ

# The bucket a NULL production_orders.payment_method falls into. Every
# historical order has payment_method IS NULL today (Fase 3 only started
# requiring it going forward) -- without this explicit bucket, a plain
# GROUP BY would silently hide or drop every one of them. Text is Spanish
# on purpose: it's a label the (Colombian, Spanish-speaking) user reads.
MISSING_PAYMENT_METHOD_LABEL = "SIN FORMA DE PAGO"

MSG_INVALID_FROM = "La fecha inicial no es válida. Usa el formato AAAA-MM-DD."
MSG_INVALID_TO = "La fecha final no es válida. Usa el formato AAAA-MM-DD."
MSG_FROM_AFTER_TO = "La fecha inicial no puede ser posterior a la final. Cambia una de las dos e intenta de nuevo."

# date.fromisoformat also takes 20260101 and 2026-W01-1: the API asks for
# exactly YYYY-MM-DD.
_ISO_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")


class InvalidDateRangeError(ValueError):
    """A bad /api/cash-summary range; the message is the Spanish one for the staff."""


@dataclass
class CashSummaryRow:
    """One (order_date, payment_method) bucket's totals.

    `total` is the sum of unit_price * quantity for plates in this bucket
    that DO have a unit_price -- Postgres' SUM() already skips NULLs, so a
    bucket that mixes priced and unpriced plates totals only the priced
    ones. The unpriced ones are never folded in here; they show up
    separately in CashSummary.missing_price instead.
    """

    payment_method: str
    n_plates: int
    total_qty: int
    total: Decimal


@dataclass
class CashSummaryDay:
    """One order_date's buckets, plus that date's own subtotal."""

    order_date: date
    rows: list[CashSummaryRow]
    subtotal: Decimal


@dataclass
class MissingPriceWarning:
    """One plate in range with unit_price IS NULL -- surfaced explicitly so
    it can never be mistaken for a silent 0 in the totals above."""

    order_id: int
    order_number: str
    plate_type: str


@dataclass
class CashSummary:
    days: list[CashSummaryDay]
    missing_price: list[MissingPriceWarning]
    grand_total: Decimal


def build_cash_summary(conn: psycopg.Connection[DictRow], *, desde: date, hasta: date) -> CashSummary:
    """Aggregate paid production for [desde, hasta] (both inclusive dates),
    grouped by `order_date` then `payment_method` -- see the module docstring
    and ARCHITECTURE_AND_POS_PLAN.md's "Cuadre de caja" section for the full
    reasoning behind every rule enforced here:

    - Always grouped by order_date, never payment_date/fecha de transferencia.
    - COALESCE(payment_method, 'SIN FORMA DE PAGO') is mandatory (see
      MISSING_PAYMENT_METHOD_LABEL).
    - is_voided (never produced) and is_plate_annulled (blank wasted, never
      charged) plates are excluded from every total.
    - A plate with unit_price IS NULL is NEVER coalesced to 0 -- it's
      dropped from `total` (Postgres SUM() skips NULLs) and surfaced
      separately, in full, via `missing_price`.
    """
    if desde > hasta:
        raise ValueError("La fecha 'desde' no puede ser posterior a la fecha 'hasta'.")

    grouped = orders_service.cash_summary_buckets(
        conn, desde=desde, hasta=hasta, missing_label=MISSING_PAYMENT_METHOD_LABEL
    )
    missing_rows = orders_service.unpriced_plates(conn, desde=desde, hasta=hasta)

    days: list[CashSummaryDay] = []
    grand_total = Decimal("0")
    for order_date_value, day_rows in groupby(grouped, key=lambda r: r["order_date"]):
        rows: list[CashSummaryRow] = []
        subtotal = Decimal("0")
        for r in day_rows:
            total = r["total"] if r["total"] is not None else Decimal("0")
            rows.append(
                CashSummaryRow(
                    payment_method=r["payment_method"],
                    n_plates=r["n_plates"],
                    total_qty=r["total_qty"],
                    total=total,
                )
            )
            subtotal += total
        days.append(CashSummaryDay(order_date=order_date_value, rows=rows, subtotal=subtotal))
        grand_total += subtotal

    missing_price = [
        MissingPriceWarning(order_id=r["order_id"], order_number=r["order_number"], plate_type=r["plate_type"])
        for r in missing_rows
    ]

    return CashSummary(days=days, missing_price=missing_price, grand_total=grand_total)


def order_count(conn: psycopg.Connection[DictRow], *, desde: date, hasta: date) -> int:
    """How many orders build_cash_summary includes: those with at least one
    plate neither voided nor annulled; an unpriced plate still counts its order."""
    return orders_service.cash_summary_order_count(conn, desde=desde, hasta=hasta)


def _parse_day(raw: str | None, message: str) -> date:
    """One end of the range: today in Bogota when blank, else exactly YYYY-MM-DD."""
    value = (raw or "").strip()
    if not value:
        return datetime.now(BOGOTA_TZ).date()
    if not _ISO_DATE.fullmatch(value):
        raise InvalidDateRangeError(message)
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise InvalidDateRangeError(message) from None


def parse_date_range(raw_from: str | None, raw_to: str | None) -> tuple[date, date]:
    """The (from, to) dates of the API's `from`/`to` query params, each
    defaulting to today in Bogota. Raises InvalidDateRangeError on a bad date
    or when from is after to."""
    start = _parse_day(raw_from, MSG_INVALID_FROM)
    end = _parse_day(raw_to, MSG_INVALID_TO)
    if start > end:
        raise InvalidDateRangeError(MSG_FROM_AFTER_TO)
    return start, end


def totals_by_payment_method(summary: CashSummary) -> list[tuple[str, Decimal]]:
    """The total of each payment method across every day of `summary`
    (SIN FORMA DE PAGO included), ordered by payment method name."""
    totals: dict[str, Decimal] = {}
    for day in summary.days:
        for row in day.rows:
            totals[row.payment_method] = totals.get(row.payment_method, Decimal("0")) + row.total
    return sorted(totals.items())


def missing_price_orders(summary: CashSummary) -> list[tuple[int, str]]:
    """The distinct (order_id, order_number) behind `summary.missing_price`,
    in the order they first appear."""
    return list(dict.fromkeys((w.order_id, w.order_number) for w in summary.missing_price))


def _cop(value: Decimal) -> str:
    """Colombian peso display formatting for the PDF export: thousands
    separated by '.', no decimals (e.g. Decimal('1954000') -> '$1.954.000').

    Deliberately duplicated (not imported) from app/web/helpers.format_cop's
    formula -- this service never imports from app.web (a domain's service is
    the layer its routes depend on, not the other way around), and this
    module's PDF rendering is otherwise pure/framework-free, so a one-line
    local copy is simpler than introducing a shared formatting module for a
    single formula. Both must stay in sync if the format ever changes.
    """
    return f"${value:,.0f}".replace(",", ".")


def render_cash_summary_pdf(summary: CashSummary, *, desde: date, hasta: date) -> bytes:
    """Render `summary` as a simple PDF table of totals, for PTO.V to print
    and hand the admin (see the plan's "Exportar a PDF" requirement).

    Deliberately simple -- one table row per (date, payment_method) bucket
    plus a grand-total row, and (if any) a second table listing the
    missing-price warnings -- no logos, no charts, mirrors the HTML view.
    Uses the same reportlab building blocks (SimpleDocTemplate + Table/
    TableStyle, portrait `letter` page size) as tests/pdf_fixtures.py's
    synthetic pedido PDFs, for consistency within the codebase.
    """
    styles = getSampleStyleSheet()
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=letter, leftMargin=36, rightMargin=36, topMargin=36, bottomMargin=36
    )

    elements: list[object] = [
        Paragraph(f"Cuadre de caja: {desde.isoformat()} a {hasta.isoformat()}", styles["Title"]),
        Spacer(1, 12),
    ]

    header = ["Fecha", "Forma de pago", "Placas", "Cantidad", "Total"]
    data: list[list[str]] = [header]
    for day in summary.days:
        for row in day.rows:
            data.append(
                [
                    day.order_date.isoformat(),
                    row.payment_method,
                    str(row.n_plates),
                    str(row.total_qty),
                    _cop(row.total),
                ]
            )
    data.append(["", "", "", "TOTAL", _cop(summary.grand_total)])

    table_style = TableStyle(
        [
            ("GRID", (0, 0), (-1, -1), 0.5, colors.black),
            ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
        ]
    )
    elements.append(Table(data, style=table_style))

    if summary.missing_price:
        elements.append(Spacer(1, 18))
        elements.append(Paragraph("Placas sin precio (no incluidas en el total)", styles["Heading3"]))
        warn_header = ["Orden", "Tipo de placa"]
        warn_data: list[list[str]] = [warn_header] + [
            [w.order_number, w.plate_type] for w in summary.missing_price
        ]
        warn_style = TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.5, colors.black),
                ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
            ]
        )
        elements.append(Table(warn_data, style=warn_style))

    doc.build(elements)
    return buffer.getvalue()
