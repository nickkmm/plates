from __future__ import annotations

from dataclasses import asdict

from flask import Response, abort, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from pydantic import BaseModel, ValidationError

from app.orders import review_cases
from app.orders.schemas import (
    CityList,
    ReviewCaseCorrection,
    ReviewCaseDecision,
    ReviewCaseList,
    ReviewCaseOut,
)
from app.shared import db
from app.shared.api import ErrorResponse, FieldErrorResponse, error_response, field_error_response
from app.shared.auth import has_permission, permission_required, signed_in_user
from app.shared.cities import CITIES

bp = APIBlueprint("review_cases_api", __name__, url_prefix="/api/review-cases", abp_tags=[Tag(name="orders")])

PERMISSION = "duplicates.review"
CUSTOMER_PERMISSION = "customers.manage"
MSG_INVALID_BODY = "No pudimos leer los cambios de este caso. Recarga la página e intenta de nuevo."

for _model in (ReviewCaseDecision, ReviewCaseCorrection):
    bp.components_schemas[_model.__name__] = Schema(**_model.model_json_schema())


def _body(model: type[BaseModel]) -> dict[str, object]:
    schema = {"$ref": f"#/components/schemas/{model.__name__}"}
    return {"required": True, "content": {"application/json": {"schema": schema}}}


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _invalid_body() -> Response:
    return error_response(400, "invalid_body", MSG_INVALID_BODY)


def _not_found() -> Response:
    return error_response(404, "not_found", review_cases.MSG_CASE_NOT_FOUND)


def _changed() -> Response:
    return error_response(409, "review_case_changed", review_cases.MSG_CASE_CHANGED)


@bp.get(
    "",
    summary="The stored values someone has to check, the postponed ones last",
    responses={200: ReviewCaseList, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(PERMISSION)
def list_review_cases() -> Response:
    with db.get_conn() as conn:
        cases = review_cases.list_cases(conn)
    items = [ReviewCaseOut.model_validate(asdict(case)) for case in cases]
    return jsonify(ReviewCaseList(items=items).model_dump(mode="json"))


@bp.get(
    "/cities",
    summary="The cities a plate can have",
    responses={200: CityList, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(PERMISSION)
def list_review_cities() -> Response:
    return jsonify(CityList(items=list(CITIES)).model_dump())


@bp.put(
    "/decision",
    summary="Accept a case as it is, leave it for later, or take that back with null",
    responses={
        204: None, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse, 409: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body(ReviewCaseDecision)},
)
@permission_required(PERMISSION)
def decide_review_case() -> Response:
    try:
        body = ReviewCaseDecision.model_validate(request.get_json(silent=True))
    except ValidationError:
        return _invalid_body()
    try:
        with db.get_conn() as conn:
            review_cases.decide(
                conn, body.key, body.fingerprint, body.decision, user_id=signed_in_user().user_id,
            )
            conn.commit()
    except review_cases.CaseNotFoundError:
        return _not_found()
    except review_cases.CaseChangedError:
        return _changed()
    return Response(status=204)


@bp.post(
    "/correction",
    summary="Correct the value of a case; a customer's also needs customers.manage",
    responses={
        204: None, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse,
        409: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body(ReviewCaseCorrection)},
)
@permission_required(PERMISSION)
def correct_review_case() -> Response:
    try:
        body = ReviewCaseCorrection.model_validate(request.get_json(silent=True))
    except ValidationError:
        return _invalid_body()
    if review_cases.is_customer_case(body.key) and not has_permission(CUSTOMER_PERMISSION):
        abort(403)
    changes = body.model_dump(exclude_unset=True, exclude={"key", "fingerprint", "target_id"})
    try:
        with db.get_conn() as conn:
            review_cases.correct(
                conn, body.key, body.fingerprint, body.target_id, changes, user_id=signed_in_user().user_id,
            )
            conn.commit()
    except review_cases.InvalidCorrectionError:
        return _invalid_body()
    except review_cases.CaseNotFoundError:
        return _not_found()
    except review_cases.CaseChangedError:
        return _changed()
    except review_cases.CorrectionFieldsError as exc:
        return field_error_response(exc.fields)
    return Response(status=204)
