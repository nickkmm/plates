"""/api/users -- the JSON users API: list, create, read and change login
accounts, and set a user's password. The same operations as the /usuarios
screen (app/auth/admin_routes.py), which stays as it is.

Routes stay thin: read the input, check it with app/auth/service.py (the
rules and their Spanish messages), write through app.auth.repository in one
transaction, in the same order as admin_routes.py, and return a schema from
app/auth/schemas.py. A role change, a deactivation and a password change
revoke the user's refresh tokens (app/auth/refresh_tokens.py) in that same
transaction. No response ever carries the password hash. Every endpoint
needs users.manage. Every response is `Cache-Control: no-store`.

The blueprint is exempt from Flask-WTF CSRF (app/web/app.py): POST, PATCH
and PUT must send `X-Requested-With: XMLHttpRequest` instead
(app/shared/api.py). See docs/WEB.md, "API", "Domain API pattern".
"""

from __future__ import annotations

import psycopg
from flask import Response, current_app, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from pydantic import ValidationError
from werkzeug.security import generate_password_hash

from app.auth import refresh_tokens, repository, service
from app.auth.repository import UserRecord
from app.auth.schemas import ManagedUserList, ManagedUserOut, PasswordSet, UserCreate, UserPath, UserUpdate
from app.shared import db
from app.shared.api import (
    ErrorResponse,
    FieldErrorResponse,
    error_response,
    field_error_response,
    http_error_response,
)
from app.shared.auth import permission_required, signed_in_user

bp = APIBlueprint("users_api", __name__, url_prefix="/api/users", abp_tags=[Tag(name="users")])

# The request bodies are declared for the contract only: the views validate
# them by hand, so every bad body answers invalid_body or invalid_fields
# (flask-openapi3's own validation would answer its 422 body).
for _model in (UserCreate, UserUpdate, PasswordSet):
    bp.components_schemas[_model.__name__] = Schema(**_model.model_json_schema())


def _body(name: str) -> dict:
    return {"required": True, "content": {"application/json": {"schema": {"$ref": f"#/components/schemas/{name}"}}}}


PERMISSION = "users.manage"

MSG_INVALID_BODY = "No pudimos leer los datos del usuario. Recarga la página e intenta de nuevo."
MSG_INVALID_PASSWORD_BODY = "No pudimos leer la contraseña. Recarga la página e intenta de nuevo."

# The field each service message belongs to (answered as 400 invalid_fields).
FIELD_OF_MESSAGE = {
    service.MSG_BAD_USERNAME: "username",
    service.MSG_NO_ROLE: "roles",
    service.MSG_INVALID_ROLE: "roles",
    service.MSG_SHORT_PASSWORD: "password",
    service.MSG_PASSWORD_MISMATCH: "password_confirm",
}
# The lock-out rules, answered as 409 with their own code.
CONFLICT_CODE_OF_MESSAGE = {
    service.MSG_SELF_DEACTIVATE: "cannot_deactivate_self",
    service.MSG_SELF_ADMIN_REMOVAL: "cannot_remove_own_admin",
    service.MSG_LAST_ADMIN: "last_active_admin",
}


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _user_out(user: UserRecord) -> ManagedUserOut:
    return ManagedUserOut(
        id=user.id, username=user.username, roles=user.roles, active=user.active, created_at=user.created_at
    )


def _validation_error(message: str) -> Response:
    if message in CONFLICT_CODE_OF_MESSAGE:
        return error_response(409, CONFLICT_CODE_OF_MESSAGE[message], message)
    return field_error_response({FIELD_OF_MESSAGE[message]: message})


@bp.get(
    "",
    summary="Every user, active or not, by id",
    responses={200: ManagedUserList, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(PERMISSION)
def list_users() -> Response:
    with db.get_conn() as conn:
        rows = repository.list_users(conn)
    # mode="json" writes the dates as ISO 8601 (Flask's jsonify would write
    # an RFC 822 date).
    return jsonify(ManagedUserList(items=[_user_out(u) for u in rows]).model_dump(mode="json"))


@bp.post(
    "",
    summary="Create a user with a password and roles",
    responses={
        201: ManagedUserOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 409: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body("UserCreate")},
)
@permission_required(PERMISSION)
def create_user() -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        body = UserCreate.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    username = body.username.strip()
    try:
        with db.get_conn() as conn:
            error = service.validate_new_user(
                conn, username=username, password=body.password, password_confirm=body.password_confirm,
                roles=body.roles,
            )
            if error:
                return _validation_error(error)
            user_id = repository.create_user(
                conn, username=username, password_hash=generate_password_hash(body.password),
                roles=body.roles, assigned_by=signed_in_user().user_id,
            )
            conn.commit()
            user = repository.get_user_by_id(conn, user_id)
    except psycopg.errors.UniqueViolation:
        return error_response(409, "username_exists", service.MSG_DUPLICATE_USERNAME)
    assert user is not None, "the user was just created"

    current_app.logger.info(
        "user created: by=%s user=%s roles=%s", signed_in_user().username, username, ",".join(sorted(set(body.roles)))
    )
    response = jsonify(_user_out(user).model_dump(mode="json"))
    response.status_code = 201
    return response


@bp.get(
    "/<int:user_id>",
    summary="One user",
    responses={200: ManagedUserOut, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(PERMISSION)
def get_user(path: UserPath) -> Response:
    with db.get_conn() as conn:
        user = repository.get_user_by_id(conn, path.user_id)
    if user is None:
        return http_error_response(404)
    return jsonify(_user_out(user).model_dump(mode="json"))


@bp.patch(
    "/<int:user_id>",
    summary="Change a user's roles or active flag",
    responses={
        200: ManagedUserOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse,
        404: ErrorResponse, 409: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body("UserUpdate")},
)
@permission_required(PERMISSION)
def update_user(path: UserPath) -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or any(value is None for value in data.values()):
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        changes = UserUpdate.model_validate(data).model_dump(exclude_unset=True)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    user_id = path.user_id
    actor_id = signed_in_user().user_id
    with db.get_conn() as conn:
        user = repository.get_user_by_id(conn, user_id)
        if user is None:
            return http_error_response(404)
        roles: list[str] = changes.get("roles", user.roles)
        active: bool = changes.get("active", user.active)
        error = service.validate_user_update(conn, target=user, actor_id=actor_id, roles=roles, active=active)
        if error:
            return _validation_error(error)
        repository.set_user_roles(conn, user_id, roles, assigned_by=actor_id)
        repository.update_user(conn, user_id, active=active)
        if set(roles) != set(user.roles) or (user.active and not active):
            refresh_tokens.revoke_user(conn, user_id)
        conn.commit()
        updated = repository.get_user_by_id(conn, user_id)
    assert updated is not None, "the user was just updated"

    current_app.logger.info(
        "user updated: by=%s user=%s roles=%s", signed_in_user().username, user.username, ",".join(sorted(set(roles)))
    )
    return jsonify(_user_out(updated).model_dump(mode="json"))


@bp.put(
    "/<int:user_id>/password",
    summary="Set a user's password and end their sessions",
    responses={204: None, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
    openapi_extensions={"requestBody": _body("PasswordSet")},
)
@permission_required(PERMISSION)
def set_password(path: UserPath) -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_PASSWORD_BODY)
    try:
        body = PasswordSet.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_PASSWORD_BODY)

    with db.get_conn() as conn:
        user = repository.get_user_by_id(conn, path.user_id)
        if user is None:
            return http_error_response(404)
        error = service.validate_password(body.password, body.password_confirm)
        if error:
            return _validation_error(error)
        repository.set_user_password(conn, user.id, generate_password_hash(body.password))
        refresh_tokens.revoke_user(conn, user.id)
        conn.commit()

    current_app.logger.info(
        "user password reset: by=%s user=%s roles=%s", signed_in_user().username, user.username, ",".join(user.roles)
    )
    return Response(status=204)
