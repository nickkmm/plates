"""/api/production-orders -- the JSON production orders API: the board list,
one order's detail, the status steps (advance or undo) and the signed
delivery with its signature download.

Routes stay thin: read the input, call app/production/service.py (the
transition rules and the step permissions the Next.js board mirrors), return a
schema from app/production/schemas.py. Reading needs production.view; a step
needs production.manage or production.deliver, and then may_advance /
may_undo decide, from the posted expected_status, whether this user may make
it. Delivering (ready -> delivered) needs the recipient's signature, so it goes
through the multipart /delivery endpoint; an advance from ready through
/events answers 409 signature_required. Every response is
`Cache-Control: no-store`.

The blueprint is exempt from Flask-WTF CSRF (app/web/app.py): the POST must
send `X-Requested-With: XMLHttpRequest` instead (app/shared/api.py). See
docs/WEB.md, "API", "Domain API pattern".
"""

from __future__ import annotations

from dataclasses import asdict

import psycopg
from flask import Response, current_app, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from psycopg.rows import DictRow
from pydantic import ValidationError

from app.declarations import repository as declarations_repository
from app.declarations.repository import REASON_LOSS
from app.production import repository, service
from app.production.repository import STATUS_DELIVERED, STATUS_READY
from app.production.schemas import (
    ProductionDeclarationCardOut,
    ProductionDeclarationOut,
    ProductionDeliveryCreate,
    ProductionDeliveryOut,
    ProductionEventCreate,
    ProductionEventOut,
    ProductionOrderList,
    ProductionOrderOut,
    ProductionOrderPath,
    ProductionOrderQuery,
    ProductionOrderSummary,
    ProductionPlateOut,
    StatusConflictDetail,
    StatusConflictResponse,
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
from app.shared.normalize import inventory_category
from app.shared.uploads import UploadError, resolve_upload_path, save_signature_file, send_stored_file

bp = APIBlueprint(
    "production_api", __name__, url_prefix="/api/production-orders", abp_tags=[Tag(name="production")],
)

# The event body is declared for the contract only: the view validates it by
# hand, so every bad body answers invalid_body (flask-openapi3's own
# validation would answer its 422 body).
bp.components_schemas["ProductionEventCreate"] = Schema(**ProductionEventCreate.model_json_schema())
_EVENT_BODY = {
    "required": True,
    "content": {"application/json": {"schema": {"$ref": "#/components/schemas/ProductionEventCreate"}}},
}
# Same for the multipart body of a signed delivery.
bp.components_schemas["ProductionDeliveryCreate"] = Schema(**ProductionDeliveryCreate.model_json_schema())
_DELIVERY_BODY = {
    "required": True,
    "content": {"multipart/form-data": {"schema": {"$ref": "#/components/schemas/ProductionDeliveryCreate"}}},
}
_SIGNATURE_FILE = {
    "description": "The signature",
    "content": {"image/png": {"schema": {"type": "string", "format": "binary"}}},
}

READ_PERMISSION = "production.view"
STEP_PERMISSIONS = (service.MANAGE_PERMISSION, service.DELIVER_PERMISSION)
SIGNATURE_PERMISSIONS = (READ_PERMISSION, "records.view")
MAX_RECEIVED_BY_NAME = 120
MAX_RECEIVED_BY_DOCUMENT = 30

MSG_INVALID_BODY = "No pudimos leer el cambio de estado. Recarga la página e intenta de nuevo."
MSG_SIGNATURE_REQUIRED = "Para entregar el pedido se necesita la firma de quien recibe."
MSG_NAME_REQUIRED = "Escribe el nombre de quien recibe."
MSG_NAME_TOO_LONG = f"El nombre de quien recibe puede tener hasta {MAX_RECEIVED_BY_NAME} caracteres."
MSG_DOCUMENT_TOO_LONG = f"El documento de quien recibe puede tener hasta {MAX_RECEIVED_BY_DOCUMENT} caracteres."


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _order_out(conn: psycopg.Connection[DictRow], order_id: int) -> ProductionOrderOut | None:
    """The detail of the order, or None when it does not exist."""
    order = repository.get_production_order(conn, order_id)
    if order is None:
        return None
    return ProductionOrderOut(
        id=order.id, order_number=order.order_number, order_date=order.order_date,
        customer=order.requested_by, delivery_date=order.delivery_date,
        client_order_number=order.client_order_number, tracking_number=order.tracking_number,
        notes=order.notes, received_by=order.received_by, status=order.production_status, status_changed_at=order.status_changed_at,
        plates=[
            ProductionPlateOut(**asdict(p), material=inventory_category(p.plate_type))
            for p in repository.list_production_plates(conn, order_id)
        ],
        events=[ProductionEventOut(**asdict(e)) for e in service.timeline(conn, order_id)],
        declaration_ids=order.declaration_ids,
        declarations=_declarations_out(conn, order_id),
        delivery=_delivery_out(conn, order_id) if order.production_status == STATUS_DELIVERED else None,
    )


def _declarations_out(conn: psycopg.Connection[DictRow], order_id: int) -> list[ProductionDeclarationOut]:
    """The declarations linked to the order, by id: what the panel shows,
    with flags instead of the stored photo names."""
    declarations = []
    for declaration in declarations_repository.list_declarations_by_production_order(conn, order_id):
        declarant = declaration.submitted_data.get("declarant") or {}
        cards = [
            ProductionDeclarationCardOut(
                id=card.id, plate_number=card.plate_number, vehicle_type=card.vehicle_type, reason=card.reason,
                is_loss=card.reason == REASON_LOSS, plate_quantity=card.plate_quantity,
                transit_license=card.transit_license, engine_number=card.engine_number,
                chassis_number=card.chassis_number, registered_in=card.registered_in,
                vehicle_brand=card.vehicle_brand, has_front=bool(card.card_front_path),
                has_back=bool(card.card_back_path), has_used_plates=bool(card.used_plates_photo_path),
            )
            for card in declarations_repository.list_declaration_cards(conn, declaration.id)
        ]
        declarations.append(ProductionDeclarationOut(
            id=declaration.id, status=declaration.status, declarant_name=declarant.get("name"),
            declarant_document_type=declarant.get("document_type"),
            declarant_document_number=declarant.get("document_number"), declarant_phone=declarant.get("phone"),
            has_id_front=bool(declaration.declarant_id_front_path),
            has_id_back=bool(declaration.declarant_id_back_path), cards=cards,
        ))
    return declarations


def _delivery_out(conn: psycopg.Connection[DictRow], order_id: int) -> ProductionDeliveryOut:
    """The delivery block of a delivered order: its active signed delivery, or
    the legacy block when it was delivered without one."""
    delivery = repository.get_active_delivery(conn, order_id)
    if delivery is None:
        return ProductionDeliveryOut(
            legacy=True, received_by_name=None, received_by_document=None, delivered_at=None,
            delivered_by=None, has_signature=False,
        )
    return ProductionDeliveryOut(
        legacy=False, received_by_name=delivery.received_by_name,
        received_by_document=delivery.received_by_document, delivered_at=delivery.delivered_at,
        delivered_by=delivery.delivered_by, has_signature=True,
    )


def _conflict(order_id: int, code: str, message: str) -> Response:
    """409 StatusConflictResponse with the order's status now (404 when it is
    gone)."""
    with db.get_conn() as conn:
        current = repository.get_production_status(conn, order_id)
    if current is None:
        return http_error_response(404)
    conflict = StatusConflictResponse(error=StatusConflictDetail(code=code, message=message, current_status=current))
    response = jsonify(conflict.model_dump())
    response.status_code = 409
    return response


def _json(body: ProductionOrderOut | ProductionOrderList) -> Response:
    # mode="json" writes the dates as ISO 8601 (Flask's jsonify would write
    # an RFC 822 date).
    return jsonify(body.model_dump(mode="json"))


@bp.get(
    "",
    summary="The production board: orders filtered by status, customer, delivery date or search",
    responses={200: ProductionOrderList, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(READ_PERMISSION)
def list_production_orders(query: ProductionOrderQuery) -> Response:
    try:
        with db.get_conn() as conn:
            rows = service.search_orders(
                conn, status=query.status, customer=query.customer, delivery_from=query.delivery_from,
                delivery_to=query.delivery_to, q=query.q, delivered_since=query.delivered_since,
            )
    except service.InvalidFilterError as exc:
        return error_response(400, "invalid_filter", str(exc))
    items = [
        ProductionOrderSummary(
            id=row.id, order_number=row.order_number, customer=row.requested_by, plates=row.plates,
            delivery_date=row.delivery_date, has_declaration=row.has_declaration,
            status=row.production_status, status_changed_at=row.status_changed_at,
        )
        for row in rows
    ]
    return _json(ProductionOrderList(items=items))


@bp.get(
    "/<int:order_id>",
    summary="One production order with its plates, status history and declarations",
    responses={200: ProductionOrderOut, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(READ_PERMISSION)
def get_production_order(path: ProductionOrderPath) -> Response:
    with db.get_conn() as conn:
        order = _order_out(conn, path.order_id)
    if order is None:
        return http_error_response(404)
    return _json(order)


@bp.post(
    "/<int:order_id>/events",
    summary="Move a production order one step forward or back",
    responses={
        200: ProductionOrderOut, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse,
        404: ErrorResponse, 409: StatusConflictResponse,
    },
    openapi_extensions={"requestBody": _EVENT_BODY},
)
@permission_required(*STEP_PERMISSIONS)
def create_production_event(path: ProductionOrderPath) -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        body = ProductionEventCreate.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    user = signed_in_user()
    forward = body.type == service.EVENT_ADVANCE
    with db.get_conn() as conn:
        if repository.get_production_status(conn, path.order_id) is None:
            return http_error_response(404)
    allowed = service.may_advance if forward else service.may_undo
    if not allowed(body.expected_status, user.perms):
        return http_error_response(403)
    if forward and body.expected_status == STATUS_READY:
        # Delivering needs the recipient's signature: POST .../delivery.
        return _conflict(path.order_id, "signature_required", MSG_SIGNATURE_REQUIRED)

    move = service.advance_order if forward else service.revert_order
    try:
        with db.get_conn() as conn:
            new_status = move(conn, path.order_id, user.user_id, expected_status=body.expected_status)
            conn.commit()
    except ValueError as exc:
        return _conflict(path.order_id, "status_changed", str(exc))
    current_app.logger.info(
        "production status: user=%s order_id=%s %s -> %s",
        user.username, path.order_id, body.expected_status, new_status,
    )
    with db.get_conn() as conn:
        order = _order_out(conn, path.order_id)
    if order is None:
        return http_error_response(404)
    return _json(order)


def _delivery_field_errors() -> dict[str, str]:
    """The Spanish message of each bad text field of the delivery form."""
    errors = {}
    name = (request.form.get("received_by_name") or "").strip()
    document = (request.form.get("received_by_document") or "").strip()
    if not name:
        errors["received_by_name"] = MSG_NAME_REQUIRED
    elif len(name) > MAX_RECEIVED_BY_NAME:
        errors["received_by_name"] = MSG_NAME_TOO_LONG
    if len(document) > MAX_RECEIVED_BY_DOCUMENT:
        errors["received_by_document"] = MSG_DOCUMENT_TOO_LONG
    if not (request.form.get("expected_status") or "").strip():
        errors["expected_status"] = MSG_INVALID_BODY
    return errors


@bp.post(
    "/<int:order_id>/delivery",
    summary="Deliver a ready order with the recipient's name and signature",
    responses={
        201: ProductionOrderOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse,
        404: ErrorResponse, 409: StatusConflictResponse,
    },
    openapi_extensions={"requestBody": _DELIVERY_BODY},
)
@permission_required(*STEP_PERMISSIONS)
def create_production_delivery(path: ProductionOrderPath) -> Response:
    user = signed_in_user()
    if not service.may_advance(STATUS_READY, user.perms):
        return http_error_response(403)
    with db.get_conn() as conn:
        if repository.get_production_status(conn, path.order_id) is None:
            return http_error_response(404)

    # The file is stored only once every text field passed.
    errors = _delivery_field_errors()
    if errors:
        return field_error_response(errors)
    try:
        signature_key = save_signature_file(request.files.get("signature"))
    except UploadError as exc:
        return field_error_response({"signature": str(exc)})

    expected_status = request.form["expected_status"].strip()
    try:
        with db.get_conn() as conn:
            new_status = service.deliver_order(
                conn, path.order_id, user.user_id, expected_status=expected_status,
                received_by_name=request.form["received_by_name"].strip(),
                received_by_document=(request.form.get("received_by_document") or "").strip() or None,
                signature_key=signature_key,
            )
            conn.commit()
    except (ValueError, psycopg.errors.UniqueViolation) as exc:
        # Nothing was committed: the file has no row pointing at it.
        resolve_upload_path(signature_key).unlink(missing_ok=True)
        message = str(exc) if isinstance(exc, ValueError) else service.MSG_STATUS_CHANGED
        return _conflict(path.order_id, "status_changed", message)
    current_app.logger.info(
        "production status: user=%s order_id=%s %s -> %s (signed delivery)",
        user.username, path.order_id, expected_status, new_status,
    )
    with db.get_conn() as conn:
        order = _order_out(conn, path.order_id)
    if order is None:
        return http_error_response(404)
    response = _json(order)
    response.status_code = 201
    return response


@bp.get(
    "/<int:order_id>/delivery/signature",
    summary="The recipient's signature of an order's active delivery, as a PNG",
    responses={200: _SIGNATURE_FILE, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(*SIGNATURE_PERMISSIONS)
def get_production_delivery_signature(path: ProductionOrderPath) -> Response:
    with db.get_conn() as conn:
        delivery = repository.get_active_delivery(conn, path.order_id)
    if delivery is None:
        return http_error_response(404)
    return send_stored_file(delivery.signature_key, "image/png")
