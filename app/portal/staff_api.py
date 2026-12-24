from __future__ import annotations

from datetime import datetime

from flask import Response, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from pydantic import BaseModel

from app.orders.service import pesos
from app.portal import staff_service
from app.portal.photo_urls import PHOTO_FILE_RESPONSE, line_photos_out
from app.portal.schemas import (
    PedidoLinePhotoOfPedidoPath,
    PedidoPath,
    StaffAuditEventOut,
    StaffPedidoAuditOut,
    StaffPedidoCountsOut,
    StaffPedidoCustomerOut,
    StaffPedidoDetailOut,
    StaffPedidoItemOut,
    StaffPedidoLineOut,
    StaffPedidoListOut,
    StaffPedidoOrderOut,
    StaffPedidosQuery,
    StaffPedidoUpdateIn,
    StaffPlateOrderOut,
)
from app.portal.service import (
    MSG_INVALID_TRANSITION,
    InvalidFilterError,
    InvalidTransitionError,
    PedidoNotFoundError,
    PedidoValidationError,
)
from app.shared import db
from app.shared.api import (
    ErrorResponse,
    FieldErrorResponse,
    error_response,
    field_error_response,
    http_error_response,
)
from app.shared.auth import permission_required, signed_in_user
from app.shared.uploads import send_stored_file

REVIEW_PERMISSION = "customer_pedidos.review"
MSG_INVALID_BODY = "No pudimos leer la devolución del pedido. Recarga la página e intenta de nuevo."

bp = APIBlueprint(
    "customer_pedidos_api", __name__, url_prefix="/api/customer-pedidos", abp_tags=[Tag(name="customer pedidos")],
)
bp.components_schemas[StaffPedidoUpdateIn.__name__] = Schema(**StaffPedidoUpdateIn.model_json_schema())
_UPDATE_BODY = {
    "required": True,
    "content": {"application/json": {"schema": {"$ref": f"#/components/schemas/{StaffPedidoUpdateIn.__name__}"}}},
}


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _json(body: BaseModel, status: int = 200) -> Response:
    response = jsonify(body.model_dump(mode="json"))
    response.status_code = status
    return response


def _customer_out(item: staff_service.StaffPedidoItem) -> StaffPedidoCustomerOut | None:
    if item.customer is None:
        return None
    return StaffPedidoCustomerOut(**vars(item.customer))


def _item_fields(item: staff_service.StaffPedidoItem) -> dict[str, object]:
    pedido = item.pedido
    assert pedido.number is not None and pedido.submitted_at is not None
    order = (
        StaffPedidoOrderOut(id=pedido.production_order_id, order_number=item.order_number)
        if pedido.production_order_id is not None else None
    )
    return {
        "id": pedido.id, "number": pedido.number, "state": item.tab, "customer": _customer_out(item),
        "payment_method": pedido.payment_method, "line_count": pedido.line_count,
        "submitted_at": pedido.submitted_at, "returned_at": pedido.returned_at, "return_note": pedido.return_note,
        "attended_at": pedido.attended_at, "order": order,
    }


def _item_out(item: staff_service.StaffPedidoItem) -> StaffPedidoItemOut:
    return StaffPedidoItemOut(**_item_fields(item))


def _event(at: datetime | None, by: str | None) -> StaffAuditEventOut | None:
    return StaffAuditEventOut(at=at, by=by) if at is not None else None


def _audit_out(item: staff_service.StaffPedidoItem) -> StaffPedidoAuditOut:
    pedido = item.pedido
    submitted = _event(pedido.submitted_at, pedido.submitted_by_username)
    assert submitted is not None
    return StaffPedidoAuditOut(
        submitted=submitted,
        returned=_event(pedido.returned_at, pedido.returned_by_username),
        attended=_event(pedido.attended_at, pedido.attended_by_username),
    )


def _line_out(line: staff_service.StaffPedidoLine) -> StaffPedidoLineOut:
    record = line.line
    return StaffPedidoLineOut(
        id=record.id, line_type=record.line_type, plate_type=record.plate_type, plate_number=record.plate_number,
        plate_to=record.plate_to, quantity=record.quantity, city=record.city,
        unit_price=pesos(line.unit_price), estimated_value=pesos(line.estimated_value),
        other_orders=[StaffPlateOrderOut(**vars(order)) for order in line.other_orders],
        format_warnings=line.format_warnings,
        photos=line_photos_out(record, f"{bp.url_prefix}/{record.customer_pedido_id}"),
    )


def _detail_out(detail: staff_service.StaffPedidoDetail) -> StaffPedidoDetailOut:
    total = pesos(detail.estimated_total)
    assert total is not None
    return StaffPedidoDetailOut(
        **_item_fields(detail.item), lines=[_line_out(line) for line in detail.lines],
        estimated_total=total, missing_tariff=detail.missing_tariff, audit=_audit_out(detail.item),
    )


@bp.get(
    "",
    summary="The customer pedidos of one tab, with the count of every tab",
    responses={200: StaffPedidoListOut, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(REVIEW_PERMISSION)
def list_customer_pedidos(query: StaffPedidosQuery) -> Response:
    try:
        with db.get_conn() as conn:
            result = staff_service.list_pedidos(conn, query.status)
    except InvalidFilterError as exc:
        return error_response(400, "invalid_filter", str(exc))
    return _json(StaffPedidoListOut(
        items=[_item_out(item) for item in result.items], counts=StaffPedidoCountsOut(**result.counts),
    ))


@bp.get(
    "/<int:pedido_id>",
    summary="One customer pedido with its lines, the staff checks, the estimated value and the audit",
    responses={200: StaffPedidoDetailOut, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(REVIEW_PERMISSION)
def get_customer_pedido(path: PedidoPath) -> Response:
    try:
        with db.get_conn() as conn:
            detail = staff_service.get_pedido(conn, path.pedido_id)
    except PedidoNotFoundError:
        return http_error_response(404)
    return _json(_detail_out(detail))


@bp.patch(
    "/<int:pedido_id>",
    summary="Return a customer pedido to the customer with what to fix",
    responses={
        200: StaffPedidoDetailOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse,
        404: ErrorResponse, 409: ErrorResponse,
    },
    openapi_extensions={"requestBody": _UPDATE_BODY},
)
@permission_required(REVIEW_PERMISSION)
def update_customer_pedido(path: PedidoPath) -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or set(data) - {"status", "return_note"}:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        with db.get_conn() as conn:
            detail = staff_service.return_pedido(
                conn, path.pedido_id, status=data.get("status"), note=data.get("return_note"),
                user_id=signed_in_user().user_id,
            )
            conn.commit()
    except PedidoValidationError as exc:
        return field_error_response(exc.fields)
    except PedidoNotFoundError:
        return http_error_response(404)
    except InvalidTransitionError:
        return error_response(409, "pedido_not_returnable", MSG_INVALID_TRANSITION)
    return _json(_detail_out(detail))


@bp.get(
    "/<int:pedido_id>/lines/<int:line_id>/photos/<side>",
    summary="One ownership card photo of a line of a customer pedido",
    responses={200: PHOTO_FILE_RESPONSE, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(REVIEW_PERMISSION)
def get_customer_pedido_photo(path: PedidoLinePhotoOfPedidoPath) -> Response:
    try:
        with db.get_conn() as conn:
            file_name = staff_service.line_photo_file(conn, path.pedido_id, path.line_id, path.side)
    except PedidoNotFoundError:
        return http_error_response(404)
    return send_stored_file(file_name, None)
