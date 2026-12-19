"""/api/auth -- the JSON auth API: login, refresh, logout and me.

Login sets two httpOnly, SameSite=Lax cookies (Secure when COOKIE_SECURE
is on, app/auth/login.py): `access_token`, the 5-minute JWT of
app/shared/tokens.py on path `/api`, and `refresh_token`, the opaque 30-day
token of app/auth/refresh_tokens.py on path `/api/auth` (logout must receive
it to revoke it). Both cookies live 30 days; the JWT inside `access_token`
still expires after 5 minutes. Refresh rotates the refresh token and reloads
the user's current roles and permissions; me reads only the access token,
never the database. Login, refresh and logout are public; me answers 401
without a valid access token.

The blueprint is a flask-openapi3 APIBlueprint, so the four endpoints are
described in the committed contract openapi.json (python -m
app.openapi_export).

Every POST must send `X-Requested-With: XMLHttpRequest`, the API's CSRF
defence (app/shared/api.py). There is no Flask session; see docs/WEB.md,
"JSON API (`/api`)" and "API".
"""

from __future__ import annotations

from flask import Response, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from pydantic import ValidationError

from app.auth import login as auth_login
from app.auth.schemas import LoginRequest, LoginResponse, MeResponse, MeUser, UserOut
from app.shared.api import ErrorResponse, error_response, http_error_response
from app.shared.auth import current_user
from app.shared.tokens import REFRESH_COOKIE

bp = APIBlueprint("auth_api", __name__, url_prefix="/api/auth", abp_tags=[Tag(name="auth")])

# The login body is declared for the contract only: the view keeps validating
# it by hand, so every bad body answers invalid_body (flask-openapi3's own
# validation would answer its 422 body, and parse a JSON string as JSON).
bp.components_schemas["LoginRequest"] = Schema(**LoginRequest.model_json_schema())
_LOGIN_BODY = {
    "required": True,
    "content": {"application/json": {"schema": {"$ref": "#/components/schemas/LoginRequest"}}},
}

MSG_INVALID_CREDENTIALS = "Usuario o contraseña incorrectos."
MSG_INVALID_BODY = "Escribe tu usuario y tu contraseña."


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _signed_in(signed_in: auth_login.SignedIn) -> Response:
    """200 with LoginResponse and both cookies freshly set."""
    user = signed_in.user
    body = LoginResponse(
        user=UserOut(id=user.id, username=user.username, roles=user.roles), permissions=signed_in.permissions
    )
    response = jsonify(body.model_dump())
    auth_login.set_token_cookies(response, signed_in)
    return response


@bp.post(
    "/login",
    summary="Sign in with a username and password",
    responses={200: LoginResponse, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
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

    signed_in = auth_login.sign_in(body.username.strip(), body.password)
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
    body = MeResponse(user=MeUser(id=claims.user_id, username=claims.username), permissions=list(claims.perms))
    return jsonify(body.model_dump())

