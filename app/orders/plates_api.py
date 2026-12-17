"""/api/plates -- the JSON API of the duplicates review: the plates flagged
as possible duplicates with the ones they collide with, and the edit, review
mark and deletion of a plate.

Routes stay thin: read the query or body, call app/orders/service.py (the same
update_plate, mark_plate and delete_plate the Jinja /review runs), return a
schema from app/orders/schemas.py. Every endpoint needs duplicates.review and
every response is `Cache-Control: no-store`. The PATCH and DELETE must send
`X-Requested-With: XMLHttpRequest` (app/shared/api.py).

See docs/WEB.md, "API", "Plates endpoints".
"""

from __future__ import annotations

from typing import Any

from flask import Response, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from pydantic import BaseModel, ValidationError

from app.orders import service
from app.orders.schemas import (
    CollidingPlateOut,
    PlateEdit,
    PlateOrderOut,
    PlatePath,
    PlateQuery,
    PlateReviewMark,
    ReviewPlateList,
    ReviewPlateOut,
)
from app.shared import db
from app.shared.api import (
    ErrorResponse,
    FieldErrorResponse,
    error_response,
    field_error_response,
    http_error_response,
)
from app.shared.auth import permission_required

bp = APIBlueprint("plates_api", __name__, url_prefix="/api/plates", abp_tags=[Tag(name="orders")])

# The update bodies are declared for the contract only: the view validates
# them by hand, so every bad body answers invalid_body (flask-openapi3's own
# validation would answer its 422 body).
for _model in (PlateEdit, PlateReviewMark):
    bp.components_schemas[_model.__name__] = Schema(**_model.model_json_schema())
_UPDATE_BODY = {
    "required": True,
    "content": {"application/json": {"schema": {"oneOf": [
        {"$ref": f"#/components/schemas/{name}"} for name in ("PlateEdit", "PlateReviewMark")
    ]}}},
}

PERMISSION = "duplicates.review"
MSG_INVALID_FILTER = "Esta lista solo muestra las placas posiblemente duplicadas. Recarga la página e intenta de nuevo."
MSG_INVALID_BODY = "No pudimos leer los cambios de la placa. Recarga la página e intenta de nuevo."


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _json(body: BaseModel) -> Response:
    # mode="json" writes the dates as ISO 8601.
    return jsonify(body.model_dump(mode="json"))


def _plate_fields(row: dict[str, Any]) -> dict[str, Any]:
    """The fields of a CollidingPlateOut from an orders_repository.review_rows row."""
    order = PlateOrderOut(
        id=row["order_id"], order_number=row["order_number"], order_date=row["order_date"],
        customer=row["requested_by"], production_status=row["production_status"],
    )
    return {**{name: row[name] for name in CollidingPlateOut.model_fields if name != "order"}, "order": order}


def _plate_out(review: service.ReviewPlate) -> ReviewPlateOut:
    return ReviewPlateOut(
        **_plate_fields(review.plate),
        collisions=[CollidingPlateOut(**_plate_fields(row)) for row in review.collisions],
    )


@bp.get(
    "",
    summary="The plates flagged as possible duplicates, each with its order and the plates it collides with",
    responses={200: ReviewPlateList, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(PERMISSION)
def list_plates(query: PlateQuery) -> Response:
    if query.possible_duplicate != "true":
        return error_response(400, "invalid_filter", MSG_INVALID_FILTER)
    with db.get_conn() as conn:
        plates = service.review_plates(conn)
    return _json(ReviewPlateList(items=[_plate_out(plate) for plate in plates]))


def _update_body(data: dict[str, Any]) -> PlateEdit | PlateReviewMark | None:
    """The body as one of the two shapes, or None when it is neither."""
    try:
        if "is_possible_duplicate" in data:
            return PlateReviewMark.model_validate(data)
        edit = PlateEdit.model_validate(data)
    except ValidationError:
        return None
    sent = edit.model_fields_set
    if not sent or ("is_voided" in sent and edit.is_voided is None):
        return None
    return edit


@bp.patch(
    "/<int:plate_id>",
    summary="Edit a plate, or only set or clear its possible-duplicate flag",
    responses={
        200: ReviewPlateOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse,
    },
    openapi_extensions={"requestBody": _UPDATE_BODY},
)
@permission_required(PERMISSION)
def update_plate(path: PlatePath) -> Response:
    data = request.get_json(silent=True)
    body = _update_body(data) if isinstance(data, dict) else None
    if body is None:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        with db.get_conn() as conn:
            if isinstance(body, PlateReviewMark):
                service.mark_plate(conn, path.plate_id, is_possible_duplicate=body.is_possible_duplicate)
            else:
                service.edit_plate(conn, path.plate_id, body.model_dump(exclude_unset=True))
            plate = service.review_plate(conn, path.plate_id)
            conn.commit()
    except service.PlateNotFoundError:
        return http_error_response(404)
    except service.OrderValidationError as exc:
        return field_error_response(exc.fields)
    assert plate is not None
    return _json(_plate_out(plate))


@bp.delete(
    "/<int:plate_id>",
    summary="Delete a plate",
    description=(
        "Deletes the plate and recalculates the inventory. When exactly one other flagged plate with its number "
        "remains, that one's flag is cleared."
    ),
    responses={204: None, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(PERMISSION)
def delete_plate(path: PlatePath) -> Response:
    try:
        with db.get_conn() as conn:
            service.delete_plate(conn, path.plate_id)
            conn.commit()
    except service.PlateNotFoundError:
        return http_error_response(404)
    return Response(status=204)
