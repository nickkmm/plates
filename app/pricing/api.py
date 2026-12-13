"""/api/plate-type-prices -- the JSON pricing API: the suggested price of each
plate type, and its edit.

Routes stay thin: read the input, call app/pricing/service.py, return a schema
from app/pricing/schemas.py. Reading needs pricing.manage (admin) or
orders.capture (point of sale, which suggests the price of each plate);
editing needs pricing.manage. Every response is `Cache-Control: no-store`.

The blueprint is exempt from Flask-WTF CSRF (app/web/app.py): the PUT must
send `X-Requested-With: XMLHttpRequest` instead (app/shared/api.py). See
docs/WEB.md, "API", "Domain API pattern".
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal

from flask import Response, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag

from app.pricing import service
from app.pricing.repository import PriceRow
from app.pricing.schemas import (
    PlateTypePriceList,
    PlateTypePriceOut,
    PlateTypePricePath,
    PlateTypePriceUpdate,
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

bp = APIBlueprint("pricing_api", __name__, url_prefix="/api/plate-type-prices", abp_tags=[Tag(name="pricing")])

# The update body is declared for the contract only: the view validates it by
# hand, so every bad body answers invalid_body or invalid_fields
# (flask-openapi3's own validation would answer its 422 body).
bp.components_schemas["PlateTypePriceUpdate"] = Schema(**PlateTypePriceUpdate.model_json_schema())
_UPDATE_BODY = {
    "required": True,
    "content": {"application/json": {"schema": {"$ref": "#/components/schemas/PlateTypePriceUpdate"}}},
}

READ_PERMISSIONS = ("pricing.manage", "orders.capture")
WRITE_PERMISSION = "pricing.manage"

MSG_INVALID_BODY = "No pudimos leer el precio. Recarga la página e intenta de nuevo."


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


# mode="json" writes updated_at as ISO 8601 (Flask's jsonify would write an
# RFC 822 date).
def _price_out(row: PriceRow) -> PlateTypePriceOut:
    """The row with its price in whole pesos (a stored Decimal rounded half up)."""
    unit_price = None if row.unit_price is None else int(row.unit_price.quantize(Decimal(1), ROUND_HALF_UP))
    return PlateTypePriceOut(
        plate_type=row.plate_type, unit_price=unit_price, updated_at=row.updated_at, updated_by=row.updated_by,
    )


@bp.get(
    "",
    summary="The suggested price of every plate type",
    responses={200: PlateTypePriceList, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(*READ_PERMISSIONS)
def list_prices() -> Response:
    with db.get_conn() as conn:
        rows = service.list_prices(conn)
    return jsonify(PlateTypePriceList(items=[_price_out(row) for row in rows]).model_dump(mode="json"))


@bp.put(
    "/<plate_type>",
    summary="Set the suggested price of one plate type",
    responses={
        200: PlateTypePriceOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse,
        404: ErrorResponse,
    },
    openapi_extensions={"requestBody": _UPDATE_BODY},
)
@permission_required(WRITE_PERMISSION)
def update_price(path: PlateTypePricePath) -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or set(data) - {"unit_price"}:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    try:
        with db.get_conn() as conn:
            row = service.update_price(conn, path.plate_type, data.get("unit_price"), signed_in_user().username)
            conn.commit()
    except service.PlateTypeNotFoundError:
        return http_error_response(404)
    except service.PriceValidationError as exc:
        return field_error_response(exc.fields)
    return jsonify(_price_out(row).model_dump(mode="json"))
