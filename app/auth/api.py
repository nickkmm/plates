from __future__ import annotations

from flask import Response, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from pydantic import ValidationError

from app.auth import account_links, login_limit, service
from app.auth import login as auth_login
from app.auth.schemas import (
    LinkPasswordSet,
    LoginRequest,
    LoginResponse,
    MeCustomer,
    MeResponse,
    MeUser,
    PasswordChange,
    PasswordResetRequest,
    UserOut,
)
from app.customers import service as customers_service
from app.shared import db
from app.shared.api import (
    ErrorResponse,
    FieldErrorResponse,
    client_ip,
    error_response,
    field_error_response,
    http_error_response,
)
from app.shared.auth import current_user
from app.shared.normalize_fields import MSG_EMAIL, normalize_email
from app.shared.timezones import utc_now
from app.shared.tokens import REFRESH_COOKIE

bp = APIBlueprint("auth_api", __name__, url_prefix="/api/auth", abp_tags=[Tag(name="auth")])

# The login body is declared for the contract only: the view keeps validating
# it by hand, so every bad body answers invalid_body (flask-openapi3's own
# validation would answer its 422 body, and parse a JSON string as JSON).
for _model in (LoginRequest, PasswordChange, PasswordResetRequest, LinkPasswordSet):
    bp.components_schemas[_model.__name__] = Schema(**_model.model_json_schema())


def _body(name: str) -> dict:
    return {"required": True, "content": {"application/json": {"schema": {"$ref": f"#/components/schemas/{name}"}}}}


_LOGIN_BODY = _body("LoginRequest")

MSG_INVALID_CREDENTIALS = "Usuario o contraseña incorrectos."
MSG_INVALID_BODY = "Escribe tu usuario y tu contraseña."
MSG_INVALID_PASSWORD_BODY = "Escribe tu contraseña actual y la nueva."
MSG_INVALID_LINK_BODY = "Escribe tu nueva contraseña."
MSG_INVALID_LINK = "Este enlace ya no sirve: venció, ya se usó o se reemplazó por uno más nuevo."


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _signed_in(signed_in: auth_login.SignedIn) -> Response:
    """200 with LoginResponse and both cookies freshly set."""
    user = signed_in.user
    body = LoginResponse(
        user=UserOut(id=user.id, username=user.username, roles=user.roles),
        permissions=signed_in.permissions,
        must_change_password=user.must_change_password,
    )
    response = jsonify(body.model_dump())
    auth_login.set_token_cookies(response, signed_in)
    return response


@bp.post(
    "/login",
    summary="Sign in with a username and password",
    responses={200: LoginResponse, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 429: ErrorResponse},
    openapi_extensions={"requestBody": _LOGIN_BODY},
)
def login() -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        body = LoginRequest.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    username = service.login_name(body.username)
    ip = client_ip(request)
    if login_limit.is_locked(username, utc_now()):
        login_limit.record_attempt(username, ip, succeeded=False, now=utc_now())
        return error_response(429, "too_many_attempts", login_limit.MSG_TOO_MANY_ATTEMPTS)
    signed_in = auth_login.sign_in(username, body.password)
    login_limit.record_attempt(username, ip, succeeded=signed_in is not None, now=utc_now())
    if signed_in is None:
        return error_response(401, "invalid_credentials", MSG_INVALID_CREDENTIALS)
    return _signed_in(signed_in)


@bp.post(
    "/refresh",
    summary="Rotate the refresh token and issue a new access token",
    responses={200: LoginResponse, 401: ErrorResponse, 403: ErrorResponse},
)
def refresh() -> Response:
    raw = request.cookies.get(REFRESH_COOKIE)
    signed_in = auth_login.refresh(raw) if raw else None
    if signed_in is None:
        return auth_login.clear_token_cookies(http_error_response(401))
    return _signed_in(signed_in)


@bp.post("/logout", summary="Revoke the refresh token and clear both cookies", responses={204: None, 403: ErrorResponse})
def logout() -> Response:
    raw = request.cookies.get(REFRESH_COOKIE)
    if raw:
        auth_login.sign_out(raw)
    return auth_login.clear_token_cookies(Response(status=204))


@bp.get("/me", summary="The signed-in user and their permissions", responses={200: MeResponse, 401: ErrorResponse})
def me() -> Response:
    claims = current_user()
    if claims is None:
        return http_error_response(401)
    customer = None
    if claims.customer_id is not None:
        with db.get_conn() as conn:
            record = customers_service.get_customer(conn, claims.customer_id)
        if record is not None:
            customer = MeCustomer(id=record.id, name=record.name)
    body = MeResponse(
        user=MeUser(id=claims.user_id, username=claims.username),
        permissions=list(claims.perms),
        must_change_password=claims.must_change_password,
        customer=customer,
    )
    return jsonify(body.model_dump())


@bp.put(
    "/me/password",
    summary="Change the signed-in user's password and end their other sessions",
    responses={200: LoginResponse, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
    openapi_extensions={"requestBody": _body("PasswordChange")},
)
def change_password() -> Response:
    claims = current_user()
    if claims is None:
        return http_error_response(401)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_PASSWORD_BODY)
    try:
        body = PasswordChange.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_PASSWORD_BODY)

    result = auth_login.change_password(claims.user_id, body.current_password, body.new_password)
    if result is None:
        return http_error_response(401)
    if isinstance(result, dict):
        return field_error_response(result)
    return _signed_in(result)


@bp.post(
    "/password-reset",
    summary="Email a portal user a link to set a new password; the answer never says whether the email exists",
    responses={204: None, 400: FieldErrorResponse, 403: ErrorResponse},
    openapi_extensions={"requestBody": _body("PasswordResetRequest")},
)
def request_password_reset() -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_EMAIL)
    try:
        body = PasswordResetRequest.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_EMAIL)
    try:
        address = normalize_email(body.email)
    except ValueError:
        address = None
    if address is None:
        return field_error_response({"email": MSG_EMAIL})
    account_links.request_password_reset(address)
    return Response(status=204)


@bp.post(
    "/password",
    summary="Set the password of the user a link belongs to",
    responses={204: None, 400: FieldErrorResponse, 403: ErrorResponse},
    openapi_extensions={"requestBody": _body("LinkPasswordSet")},
)
def set_password_from_link() -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_LINK_BODY)
    try:
        body = LinkPasswordSet.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_LINK_BODY)
    try:
        password_error = account_links.set_password(body.token, body.new_password)
    except account_links.InvalidLinkError:
        return error_response(400, "invalid_link", MSG_INVALID_LINK)
    if password_error:
        return field_error_response({"new_password": password_error})
    return auth_login.clear_token_cookies(Response(status=204))
