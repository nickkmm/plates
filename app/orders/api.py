"""/api/orders -- the JSON orders API, read-only: the filtered list, one
order's detail and the list's Excel export.

Routes stay thin: read the query, call app/orders/service.py (the filters,
the totals in whole pesos, the workbook), return a schema from
app/orders/schemas.py. Reading needs records.view; the point of sale's
orders.capture alone may only call the list with an exact `plate_number` or
`order_number` lookup (the /ingest duplicate warnings). Production and
declarations data come through those domains' services. Every response is
`Cache-Control: no-store`.

See docs/WEB.md, "API", "Orders endpoints".
"""

from __future__ import annotations

import io

from flask import Response, jsonify, send_file
from flask_openapi3 import APIBlueprint, Tag

from app.orders import service
from app.orders.schemas import (
    MatchedPlateOut,
    OrderCustomerOut,
    OrderDeclarationOut,
    OrderExportQuery,
    OrderList,
    OrderOut,
    OrderPath,
    OrderPlateOut,
    OrderQuery,
    OrderSummaryOut,
)
from app.production.schemas import ProductionDeliveryOut, ProductionEventOut
from app.shared import db
from app.shared.api import ErrorResponse, error_response, http_error_response
from app.shared.auth import permission_required, signed_in_user

bp = APIBlueprint("orders_api", __name__, url_prefix="/api/orders", abp_tags=[Tag(name="orders")])

READ_PERMISSION = "records.view"
CAPTURE_PERMISSION = "orders.capture"
XLSX_MIMETYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
_XLSX_FILE = {
    "description": "The orders as an Excel workbook",
    "content": {XLSX_MIMETYPE: {"schema": {"type": "string", "format": "binary"}}},
}
# The order-level point-of-sale fields of the detail (ingest.py's
# _STICKY_HEADER_FIELDS), read from order_detail's dict.
_HEADER_FIELDS = (
    "id", "order_number", "order_date", "requested_by", "receipt_type", "receipt_number", "payment_method",
    "tracking_number", "client_order_number", "delivery_date", "payment_date", "dispatched_by",
    "received_by", "notes",
)
_CUSTOMER_FIELDS = (
    "name", "type", "document_type", "document_number", "document_relation", "phone", "email", "address",
    "neighborhood", "municipality",
)


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _json(body: OrderOut | OrderList) -> Response:
    # mode="json" writes the dates as ISO 8601.
    return jsonify(body.model_dump(mode="json"))


def _blank(value: str | None) -> bool:
    return value is None or not value.strip()


@bp.get(
    "",
    summary="Orders filtered by date, customer, payment method, production status, search or exact lookup",
    responses={200: OrderList, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(READ_PERMISSION, CAPTURE_PERMISSION)
def list_orders(query: OrderQuery) -> Response:
    # orders.capture alone only looks an order up exactly (the /ingest warnings).
    if READ_PERMISSION not in signed_in_user().perms and _blank(query.plate_number) and _blank(query.order_number):
        return http_error_response(403)
    try:
        with db.get_conn() as conn:
            items = service.search_orders(
                conn, date_from=query.date_from, date_to=query.date_to, customer=query.customer,
                payment_method=query.payment_method, production_status=query.production_status, q=query.q,
                plate_number=query.plate_number, order_number=query.order_number, limit=query.limit,
            )
    except service.InvalidFilterError as exc:
        return error_response(400, "invalid_filter", str(exc))
    return _json(OrderList(items=[
        OrderSummaryOut(
            id=item.id, order_number=item.order_number, order_date=item.order_date, customer=item.customer,
            cities=item.cities, plate_count=item.plate_count, total=item.total,
            payment_method=item.payment_method, production_status=item.production_status,
            is_possible_duplicate=item.is_possible_duplicate,
            matched_plates=[
                MatchedPlateOut(
                    id=p.id, plate_number=p.plate_number, plate_type=p.plate_type, quantity=p.quantity, city=p.city,
                )
                for p in item.matched_plates
            ],
        )
        for item in items
    ]))


@bp.get(
    "/export.xlsx",
    summary="The filtered orders as an Excel workbook",
    responses={200: _XLSX_FILE, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(READ_PERMISSION)
def export_orders(query: OrderExportQuery) -> Response:
    try:
        with db.get_conn() as conn:
            export = service.export_orders(
                conn, date_from=query.date_from, date_to=query.date_to, customer=query.customer,
                payment_method=query.payment_method, production_status=query.production_status, q=query.q,
                plate_number=query.plate_number, order_number=query.order_number,
            )
    except service.InvalidFilterError as exc:
        return error_response(400, "invalid_filter", str(exc))
    return send_file(io.BytesIO(export.content), mimetype=XLSX_MIMETYPE, as_attachment=True, download_name=export.filename)


@bp.get(
    "/<int:order_id>",
    summary="One order with its customer, plates, total, production status and declarations",
    responses={200: OrderOut, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(READ_PERMISSION)
def get_order(path: OrderPath) -> Response:
    with db.get_conn() as conn:
        detail = service.get_order_detail(conn, path.order_id)
    if detail is None:
        return http_error_response(404)
    order = detail.order
    customer = None
    if order["customer_id"] is not None:
        customer = OrderCustomerOut(
            id=order["customer_id"], **{name: order[f"customer_{name}"] for name in _CUSTOMER_FIELDS},
        )
    plates = [OrderPlateOut(**{**plate, "unit_price": service.pesos(plate["unit_price"])}) for plate in detail.plates]
    return _json(OrderOut(
        **{name: order[name] for name in _HEADER_FIELDS},
        is_voided=any(plate.is_voided for plate in plates),
        customer=customer,
        plates=plates,
        plate_count=detail.summary.plate_count,
        total=service.pesos(detail.summary.total) or 0,
        production_status=detail.summary.production_status,
        events=[ProductionEventOut.model_validate(event, from_attributes=True) for event in detail.events],
        delivery=None if detail.delivery is None else ProductionDeliveryOut.model_validate(
            detail.delivery, from_attributes=True,
        ),
        declarations=[OrderDeclarationOut(id=d.id, status=d.status) for d in detail.declarations],
    ))
