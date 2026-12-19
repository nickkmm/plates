"""/api/customers/<id>/users -- a customer's portal users: list them,
create one with a temporary password and turn one on or off.

Routes stay thin: read the input, check the customer with
app/customers/service.py (it must exist and be eligible for the portal),
write through app/auth/portal_accounts.py (the users SQL stays in app.auth)
and return a schema from app/customers/schemas.py. Every endpoint needs
customers.manage. Every response is `Cache-Control: no-store`.

POST and PATCH must send `X-Requested-With: XMLHttpRequest`, the API's CSRF
defence (app/shared/api.py). See docs/WEB.md, "Customers endpoints".
"""

from __future__ import annotations

from dataclasses import asdict

from flask import Response, current_app, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from pydantic import ValidationError

from app.auth import portal_accounts
from app.auth import service as auth_service
from app.customers import service
from app.customers.schemas import (
    CustomerPath,
    PortalUserCreate,
    PortalUserList,
    PortalUserOut,
    PortalUserPath,
    PortalUserUpdate,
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

bp = APIBlueprint(
    "customer_portal_users_api", __name__, url_prefix="/api/customers", abp_tags=[Tag(name="customers")]
)

# The request bodies are declared for the contract only: the views validate
# them by hand, so every bad body answers invalid_body (flask-openapi3's own
# validation would answer its 422 body).
for _model in (PortalUserCreate, PortalUserUpdate):
    bp.components_schemas[_model.__name__] = Schema(**_model.model_json_schema())


def _body(name: str) -> dict:
    return {"required": True, "content": {"application/json": {"schema": {"$ref": f"#/components/schemas/{name}"}}}}


PERMISSION = "customers.manage"

MSG_INVALID_BODY = "No pudimos leer los datos del usuario. Recarga la página e intenta de nuevo."


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _out(user: portal_accounts.PortalUser) -> dict:
    # mode="json" writes the dates as ISO 8601 (Flask's jsonify would write
    # an RFC 822 date).
    return PortalUserOut(**asdict(user)).model_dump(mode="json")


@bp.get(
    "/<int:customer_id>/users",
    summary="A customer's portal users",
    responses={200: PortalUserList, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(PERMISSION)
def list_portal_users(path: CustomerPath) -> Response:
    with db.get_conn() as conn:
        customer = service.get_customer(conn, path.customer_id)
        if customer is None:
            return http_error_response(404)
        users = portal_accounts.list_portal_users(conn, customer.id)
    return jsonify({"items": [_out(u) for u in users]})


@bp.post(
    "/<int:customer_id>/users",
    summary="Create a portal user with a temporary password",
    responses={
        201: PortalUserOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse,
        404: ErrorResponse, 409: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body("PortalUserCreate")},
)
@permission_required(PERMISSION)
def create_portal_user(path: CustomerPath) -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        body = PortalUserCreate.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    username = body.username.strip()
    try:
        with db.get_conn() as conn:
            customer = service.get_customer(conn, path.customer_id)
            if customer is None:
                return http_error_response(404)
            reason = service.portal_ineligibility(customer)
            if reason:
                return error_response(409, "customer_not_eligible", reason)
            user = portal_accounts.create_portal_user(
                conn, customer_id=customer.id, username=username, temporary_password=body.temporary_password,
                created_by=signed_in_user().user_id,
            )
            conn.commit()
    except portal_accounts.PortalUserValidationError as exc:
        return field_error_response(exc.fields)
    except portal_accounts.PortalUsernameExistsError:
        return error_response(409, "username_exists", auth_service.MSG_DUPLICATE_USERNAME)

    current_app.logger.info(
        "portal user created: by=%s customer=%s user=%s", signed_in_user().username, customer.id, username
    )
    response = jsonify(_out(user))
    response.status_code = 201
    return response


@bp.patch(
    "/<int:customer_id>/users/<int:user_id>",
    summary="Turn a portal user on or off",
    responses={200: PortalUserOut, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
    openapi_extensions={"requestBody": _body("PortalUserUpdate")},
)
@permission_required(PERMISSION)
def update_portal_user(path: PortalUserPath) -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        body = PortalUserUpdate.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    with db.get_conn() as conn:
        user = portal_accounts.set_portal_user_active(
            conn, customer_id=path.customer_id, user_id=path.user_id, active=body.active
        )
        if user is None:
            return http_error_response(404)
        conn.commit()

    current_app.logger.info(
        "portal user updated: by=%s customer=%s user=%s active=%s",
        signed_in_user().username, path.customer_id, user.username, user.active,
    )
    return jsonify(_out(user))
