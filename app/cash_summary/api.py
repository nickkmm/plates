"""/api/cash-summary -- the JSON cash summary API: the cuadre de caja of a date
range and its PDF.

Routes stay thin: parse the range, call app/cash_summary/service.py (the same
rules and PDF renderer as the old Jinja /cuadre), return a schema from
app/cash_summary/schemas.py. Both endpoints need cash_summary.view. Money goes
out as whole pesos, each value rounded half up from its own exact Decimal.
Every response is `Cache-Control: no-store`.

It only reads, so the X-Requested-With check (app/shared/api.py) never applies.
See docs/WEB.md, "API", "Domain API pattern".
"""

from __future__ import annotations

import io
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from flask import Response, jsonify, send_file
from flask_openapi3 import APIBlueprint, Tag

from app.cash_summary import service
from app.cash_summary.schemas import (
    CashSummaryDayOut,
    CashSummaryOut,
    CashSummaryQuery,
    CashSummaryRowOut,
    MissingPriceOrderOut,
    MissingPriceOut,
    PaymentMethodTotalOut,
)
from app.shared import db
from app.shared.api import ErrorResponse, error_response
from app.shared.auth import permission_required

bp = APIBlueprint("cash_summary_api", __name__, url_prefix="/api/cash-summary", abp_tags=[Tag(name="cash_summary")])

PERMISSION = "cash_summary.view"

_PDF = {"description": "The file", "content": {"application/pdf": {"schema": {"type": "string", "format": "binary"}}}}


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _pesos(value: Decimal) -> int:
    """Whole pesos: an exact Decimal rounded half up."""
    return int(value.quantize(Decimal(1), ROUND_HALF_UP))


def _summary_out(summary: service.CashSummary, start: date, end: date) -> CashSummaryOut:
    return CashSummaryOut(
        from_=start,
        to=end,
        total=_pesos(summary.grand_total),
        totals_by_payment_method=[
            PaymentMethodTotalOut(payment_method=method, total=_pesos(total))
            for method, total in service.totals_by_payment_method(summary)
        ],
        days=[
            CashSummaryDayOut(
                order_date=day.order_date,
                subtotal=_pesos(day.subtotal),
                rows=[
                    CashSummaryRowOut(
                        payment_method=row.payment_method, plate_count=row.n_plates, quantity=row.total_qty,
                        total=_pesos(row.total),
                    )
                    for row in day.rows
                ],
            )
            for day in summary.days
        ],
        missing_price=MissingPriceOut(
            plate_count=len(summary.missing_price),
            orders=[
                MissingPriceOrderOut(id=order_id, order_number=order_number)
                for order_id, order_number in service.missing_price_orders(summary)
            ],
        ),
    )


@bp.get(
    "",
    summary="The cash summary of a date range: totals per day and payment method, and the plates without price",
    responses={200: CashSummaryOut, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(PERMISSION)
def get_cash_summary(query: CashSummaryQuery) -> Response:
    try:
        start, end = service.parse_date_range(query.from_, query.to)
    except service.InvalidDateRangeError as exc:
        return error_response(400, "invalid_filter", str(exc))
    with db.get_conn() as conn:
        summary = service.build_cash_summary(conn, desde=start, hasta=end)
    # mode="json" writes the dates as ISO 8601; by_alias writes from_ as "from".
    return jsonify(_summary_out(summary, start, end).model_dump(mode="json", by_alias=True))


@bp.get(
    "/pdf",
    summary="The cash summary of a date range as a PDF, the same file as /cuadre/pdf",
    responses={200: _PDF, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(PERMISSION)
def get_cash_summary_pdf(query: CashSummaryQuery) -> Response:
    try:
        start, end = service.parse_date_range(query.from_, query.to)
    except service.InvalidDateRangeError as exc:
        return error_response(400, "invalid_filter", str(exc))
    with db.get_conn() as conn:
        summary = service.build_cash_summary(conn, desde=start, hasta=end)
    pdf = service.render_cash_summary_pdf(summary, desde=start, hasta=end)
    response = send_file(
        io.BytesIO(pdf), mimetype="application/pdf", as_attachment=True,
        download_name=f"cuadre_{start.isoformat()}_{end.isoformat()}.pdf",
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response
