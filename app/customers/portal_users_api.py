from __future__ import annotations

from dataclasses import asdict

from flask import Response, current_app, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from pydantic import ValidationError

from app.auth import account_links, portal_accounts
from app.auth import service as auth_service
from app.customers import service
from app.customers.schemas import (
    CustomerPath,
    PortalInvitationCreate,
    PortalInvitationOut,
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
for _model in (PortalUserCreate, PortalInvitationCreate, PortalUserUpdate):
    bp.components_schemas[_model.__name__] = Schema(**_model.model_json_schema())


def _body(name: str) -> dict:
    return {"required": True, "content": {"application/json": {"schema": {"$ref": f"#/components/schemas/{name}"}}}}


PERMISSION = "customers.manage"

MSG_INVALID_BODY = "No pudimos leer los datos del usuario. Recarga la página e intenta de nuevo."
MSG_TOO_MANY_INVITATIONS = "Enviaste muchas invitaciones en poco tiempo. Espera una hora e inténtalo de nuevo."
MSG_INVITATION_NOT_PENDING = "Este usuario ya no tiene una invitación pendiente. Recarga la página para ver su estado."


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

    try:
        with db.get_conn() as conn:
            customer = service.get_customer(conn, path.customer_id)
            if customer is None:
                return http_error_response(404)
            reason = service.portal_ineligibility(customer)
            if reason:
                return error_response(409, "customer_not_eligible", reason)
            user = portal_accounts.create_portal_user(
                conn, customer_id=customer.id, email=body.email, temporary_password=body.temporary_password,
                created_by=signed_in_user().user_id,
            )
            conn.commit()
    except portal_accounts.PortalUserValidationError as exc:
        return field_error_response(exc.fields)
    except portal_accounts.PortalEmailExistsError:
        return error_response(409, "email_exists", auth_service.MSG_DUPLICATE_EMAIL)

    current_app.logger.info(
        "portal user created: by=%s customer=%s user_id=%s", signed_in_user().username, customer.id, user.id
    )
    response = jsonify(_out(user))
    response.status_code = 201
    return response


def _send_and_answer(user: portal_accounts.PortalUser, customer_name: str, link: str, status: int) -> Response:
    email_sent = account_links.send_invitation(user.username, customer_name, link)
    current_app.logger.info(
        "portal user invited: by=%s user_id=%s email_sent=%s", signed_in_user().username, user.id, email_sent
    )
    body = PortalInvitationOut(user=PortalUserOut(**asdict(user)), link=link, email_sent=email_sent)
    response = jsonify(body.model_dump(mode="json"))
    response.status_code = status
    return response


@bp.post(
    "/<int:customer_id>/invitations",
    summary="Create a portal user and email them a link to set their password",
    responses={
        201: PortalInvitationOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse,
        404: ErrorResponse, 409: ErrorResponse, 429: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body("PortalInvitationCreate")},
)
@permission_required(PERMISSION)
def invite_portal_user(path: CustomerPath) -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        body = PortalInvitationCreate.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    try:
        with db.get_conn() as conn:
            customer = service.get_customer(conn, path.customer_id)
            if customer is None:
                return http_error_response(404)
            reason = service.portal_ineligibility(customer)
            if reason:
                return error_response(409, "customer_not_eligible", reason)
            user, link = portal_accounts.invite_portal_user(
                conn, customer_id=customer.id, email=body.email, created_by=signed_in_user().user_id,
            )
            conn.commit()
    except portal_accounts.PortalUserValidationError as exc:
        return field_error_response(exc.fields)
    except portal_accounts.PortalEmailExistsError:
        return error_response(409, "email_exists", auth_service.MSG_DUPLICATE_EMAIL)
    except account_links.TooManyInvitationsError:
        return error_response(429, "too_many_invitations", MSG_TOO_MANY_INVITATIONS)
    return _send_and_answer(user, customer.name, link, 201)


@bp.post(
    "/<int:customer_id>/users/<int:user_id>/invitation",
    summary="Send a pending portal user a new link, which replaces the earlier one",
    responses={
        200: PortalInvitationOut, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse, 409: ErrorResponse,
        429: ErrorResponse,
    },
)
@permission_required(PERMISSION)
def invite_portal_user_again(path: PortalUserPath) -> Response:
    try:
        with db.get_conn() as conn:
            customer = service.get_customer(conn, path.customer_id)
            if customer is None:
                return http_error_response(404)
            invited = portal_accounts.invite_portal_user_again(
                conn, customer_id=customer.id, user_id=path.user_id, created_by=signed_in_user().user_id,
            )
            if invited is None:
                return http_error_response(404)
            conn.commit()
    except portal_accounts.InvitationNotPendingError:
        return error_response(409, "invitation_not_pending", MSG_INVITATION_NOT_PENDING)
    except account_links.TooManyInvitationsError:
        return error_response(429, "too_many_invitations", MSG_TOO_MANY_INVITATIONS)
    user, link = invited
    return _send_and_answer(user, customer.name, link, 200)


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
        "portal user updated: by=%s customer=%s user_id=%s active=%s",
        signed_in_user().username, path.customer_id, user.id, user.active,
    )
    return jsonify(_out(user))
