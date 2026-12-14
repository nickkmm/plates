"""/api/production-orders -- the JSON production orders API: the board list,
one order's detail and the status steps (advance or undo).

Routes stay thin: read the input, call app/production/service.py (the
transition rules and the step permissions the Jinja board also uses), return a
schema from app/production/schemas.py. Reading needs production.view; a step
needs production.manage or production.deliver, and then may_advance /
may_undo decide, from the posted expected_status, whether this user may make
it. Every response is `Cache-Control: no-store`.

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

from app.production import repository, service
from app.production.schemas import (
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
from app.shared.api import ErrorResponse, error_response, http_error_response
from app.shared.auth import permission_required, signed_in_user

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

READ_PERMISSION = "production.view"
STEP_PERMISSIONS = (service.MANAGE_PERMISSION, service.DELIVER_PERMISSION)

MSG_INVALID_BODY = "No pudimos leer el cambio de estado. Recarga la página e intenta de nuevo."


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
        notes=order.notes, status=order.production_status, status_changed_at=order.status_changed_at,
        plates=[ProductionPlateOut(**asdict(p)) for p in repository.list_production_plates(conn, order_id)],
        events=[ProductionEventOut(**asdict(e)) for e in service.timeline(conn, order_id)],
        declaration_ids=order.declaration_ids,
    )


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

    move = service.advance_order if forward else service.revert_order
    try:
        with db.get_conn() as conn:
            new_status = move(conn, path.order_id, user.user_id, expected_status=body.expected_status)
            conn.commit()
    except ValueError as exc:
        with db.get_conn() as conn:
            current = repository.get_production_status(conn, path.order_id)
        if current is None:
            return http_error_response(404)
        conflict = StatusConflictResponse(
            error=StatusConflictDetail(code="status_changed", message=str(exc), current_status=current),
        )
        response = jsonify(conflict.model_dump())
        response.status_code = 409
        return response
    current_app.logger.info(
        "production status: user=%s order_id=%s %s -> %s",
        user.username, path.order_id, body.expected_status, new_status,
    )
    with db.get_conn() as conn:
        order = _order_out(conn, path.order_id)
    if order is None:
        return http_error_response(404)
    return _json(order)
