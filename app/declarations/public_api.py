"""/api/public -- the PUBLIC (no login) JSON API of the sworn-declaration form:
its options with a fresh form token, and the submission.

The form itself is the Next.js screen /declaracion. Its availability gate, body
cap, protections, rules and messages are in submission.py; this module only
turns the outcome into JSON. The 201 body is fixed: an approved, a
`pending_review` and a honeypot submission can't be told apart.

Every response carries submission.RESPONSE_HEADERS. The POST must send
`X-Requested-With: XMLHttpRequest`, the API's CSRF defence
(app/shared/api.py). See docs/WEB.md, "API", "Public
declaration endpoints".
"""

from __future__ import annotations

from flask import Response, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from werkzeug.exceptions import RequestEntityTooLarge

from app.declarations import submission
from app.declarations.schemas import (
    DataPolicyOut,
    DeclarationFormOut,
    DeclarationReceivedOut,
    MarketingOut,
    PublicDeclarationCreate,
)
from app.shared.api import ErrorResponse, FieldErrorResponse, error_response, field_error_response
from app.shared.cities import MUNICIPALITY_CHOICES

bp = APIBlueprint(
    "public_declarations_api", __name__, url_prefix="/api/public", abp_tags=[Tag(name="public declarations")],
)

# Declared for the contract only: submission.py reads and checks the form.
bp.components_schemas["PublicDeclarationCreate"] = Schema(**PublicDeclarationCreate.model_json_schema())
_DECLARATION_BODY = {
    "required": True,
    "content": {"multipart/form-data": {"schema": {"$ref": "#/components/schemas/PublicDeclarationCreate"}}},
}


@bp.after_request
def _headers(response: Response) -> Response:
    response.headers.update(submission.RESPONSE_HEADERS)
    return response


@bp.errorhandler(RequestEntityTooLarge)
def _too_large(_exc: RequestEntityTooLarge) -> Response:
    return error_response(413, "payload_too_large", submission.ERR_TOO_LARGE)


def _unavailable() -> Response:
    return error_response(503, "unavailable", submission.ERR_UNAVAILABLE)


@bp.get(
    "/declaration-form",
    summary="What the public declaration form needs: a fresh form token, its options and the legal text",
    responses={200: DeclarationFormOut, 503: ErrorResponse},
)
def get_declaration_form() -> Response:
    if not submission.form_enabled():
        return _unavailable()
    options = submission.form_options()
    body = DeclarationFormOut(
        form_token=options.token, turnstile_site_key=options.turnstile_site_key,
        document_types=list(options.document_types), reasons=list(options.reasons),
        vehicle_types=list(options.vehicle_types), cities=list(MUNICIPALITY_CHOICES), max_plates_by_type=options.max_plates_by_type,
        max_cards=options.max_cards,
        data_policy=DataPolicyOut(
            title=options.data_policy_title, paragraph_1=options.data_policy_paragraph_1,
            paragraph_2_parts=list(options.data_policy_paragraph_2_parts),
        ),
        marketing=MarketingOut(
            statement=options.marketing_statement, choice_yes=options.marketing_choice_yes,
            choice_no=options.marketing_choice_no,
        ),
    )
    return jsonify(body.model_dump())


@bp.post(
    "/declarations",
    summary="Submit a sworn declaration; the answer never tells its status",
    responses={
        201: DeclarationReceivedOut, 400: FieldErrorResponse, 403: ErrorResponse, 413: ErrorResponse,
        429: ErrorResponse, 500: ErrorResponse, 503: ErrorResponse,
    },
    openapi_extensions={"requestBody": _DECLARATION_BODY},
)
def create_public_declaration() -> Response:
    if not submission.form_enabled():
        return _unavailable()
    # The identity photos: raise the body cap for this route only, before the
    # form is parsed; every other route keeps the global one.
    request.max_content_length = submission.MAX_REQUEST_BYTES
    refusal = submission.submit_form()
    if refusal is None:
        response = jsonify(DeclarationReceivedOut(received=True).model_dump())
        response.status_code = 201
        return response
    if refusal.field_errors:
        return field_error_response(refusal.fields)
    return error_response(refusal.status, refusal.code, refusal.message)
