"""/api/inventory and /api/blank-preparations -- the JSON inventory API: the
stock of each material and the record of an Alistamiento (blank preparation).

Routes stay thin: read the input, call app/inventory/service.py, return a
schema from app/inventory/schemas.py. Both need inventory.manage. Every
response is `Cache-Control: no-store`.

The blueprint is exempt from Flask-WTF CSRF (app/web/app.py): the POST must
send `X-Requested-With: XMLHttpRequest` instead (app/shared/api.py). See
docs/WEB.md, "API", "Domain API pattern".
"""

from __future__ import annotations

from flask import Response, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag

from app.inventory import service
from app.inventory.schemas import BlankPreparationCreate, BlankPreparationOut, InventoryOut
from app.shared import db
from app.shared.api import ErrorResponse, FieldErrorResponse, error_response, field_error_response
from app.shared.auth import permission_required

bp = APIBlueprint("inventory_api", __name__, url_prefix="/api", abp_tags=[Tag(name="inventory")])

# The create body is declared for the contract only: the view validates it by
# hand, so every bad body answers invalid_body or invalid_fields
# (flask-openapi3's own validation would answer its 422 body).
bp.components_schemas["BlankPreparationCreate"] = Schema(**BlankPreparationCreate.model_json_schema())
_CREATE_BODY = {
    "required": True,
    "content": {"application/json": {"schema": {"$ref": "#/components/schemas/BlankPreparationCreate"}}},
}

PERMISSION = "inventory.manage"
CREATE_KEYS = frozenset({"category", "quantity", "prep_date", "prepared_by"})

MSG_INVALID_BODY = "No pudimos leer el alistamiento. Recarga la página e intenta de nuevo."


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


@bp.get(
    "/inventory",
    summary="The stock of each material and the newest Alistamientos",
    responses={200: InventoryOut, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(PERMISSION)
def get_inventory() -> Response:
    with db.get_conn() as conn:
        overview = service.inventory_overview(conn)
    body = InventoryOut.model_validate(overview, from_attributes=True)
    # mode="json" writes the dates as ISO 8601 (Flask's jsonify would write
    # an RFC 822 date).
    return jsonify(body.model_dump(mode="json"))


@bp.post(
    "/blank-preparations",
    summary="Record an Alistamiento and recalculate the stock",
    responses={201: BlankPreparationOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
    openapi_extensions={"requestBody": _CREATE_BODY},
)
@permission_required(PERMISSION)
def create_blank_preparation() -> Response:
    data = request.get_json(silent=True)
    if (
        not isinstance(data, dict)
        or set(data) - CREATE_KEYS
        or not isinstance(data.get("prepared_by"), str | None)
    ):
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    try:
        with db.get_conn() as conn:
            row = service.create_blank_preparation(conn, data)
            conn.commit()
    except service.BlankPreparationValidationError as exc:
        return field_error_response(exc.fields)
    response = jsonify(BlankPreparationOut.model_validate(row).model_dump(mode="json"))
    response.status_code = 201
    return response
