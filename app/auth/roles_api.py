"""/api/roles and /api/permissions -- the JSON roles and permissions API:
list, create, read, change and delete roles, and read the permission
catalog. The Next.js /users screen reads the roles list for its role
checkboxes, its role filter and its role labels; the Next.js /users/roles
screen reads and writes all of it.

Routes stay thin: read the input, check it with app/auth/service.py (its
rules and Spanish messages), write through
app.auth.repository in one transaction, and return a schema from
app/auth/schemas.py. admin is read-only; other system roles can change only
their permissions; custom roles can change both and, with no users, be
deleted. An unknown permission code is an error, not dropped. Changing a role's permission set revokes the refresh tokens of
every user holding it (app/auth/refresh_tokens.py) in that same transaction.

Needs users.manage. Every response is `Cache-Control: no-store`. The
blueprints are exempt from Flask-WTF CSRF (app/web/app.py), like the users
API: POST, PATCH and DELETE must send `X-Requested-With: XMLHttpRequest`
instead (app/shared/api.py). See docs/WEB.md, "API", "Roles endpoints".
"""

from __future__ import annotations

import psycopg
from flask import Response, current_app, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from psycopg.rows import DictRow
from pydantic import ValidationError

from app.auth import refresh_tokens, repository, service
from app.auth.permissions import ADMIN_ROLE, PERMISSION_CODES
from app.auth.repository import RoleRecord
from app.auth.schemas import (
    PermissionList,
    PermissionOut,
    RoleCreate,
    RoleDetail,
    RoleList,
    RoleOut,
    RolePath,
    RoleUpdate,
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

bp = APIBlueprint("roles_api", __name__, url_prefix="/api/roles", abp_tags=[Tag(name="roles")])
permissions_bp = APIBlueprint(
    "permissions_api", __name__, url_prefix="/api/permissions", abp_tags=[Tag(name="permissions")]
)

# The request bodies are declared for the contract only: the views validate
# them by hand, so every bad body answers invalid_body or invalid_fields
# (flask-openapi3's own validation would answer its 422 body).
for _model in (RoleCreate, RoleUpdate):
    bp.components_schemas[_model.__name__] = Schema(**_model.model_json_schema())


def _body(name: str) -> dict:
    return {"required": True, "content": {"application/json": {"schema": {"$ref": f"#/components/schemas/{name}"}}}}


PERMISSION = "users.manage"

MSG_INVALID_BODY = "No pudimos leer los datos del rol. Recarga la página e intenta de nuevo."
MSG_ADMIN_READ_ONLY = "El rol de administrador siempre tiene todos los permisos y no se puede cambiar."
MSG_SYSTEM_ROLE_LABEL = "No se puede cambiar el nombre de un rol del sistema."

# The field each service message belongs to (answered as 400 invalid_fields).
FIELD_OF_MESSAGE = {
    service.MSG_BAD_ROLE_LABEL: "label",
    service.MSG_NO_PERMISSION: "permissions",
    service.MSG_INVALID_PERMISSION: "permissions",
}
# The rules answered as 409 with their own code.
CONFLICT_CODE_OF_MESSAGE = {
    service.MSG_DUPLICATE_ROLE_LABEL: "role_label_exists",
    service.MSG_DELETE_SYSTEM_ROLE: "system_role",
    service.MSG_DELETE_ROLE_IN_USE: "role_in_use",
}


@bp.after_request
@permissions_bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _role_detail(role: RoleRecord) -> RoleDetail:
    # admin always has every permission, whatever role_permissions stores
    # (permissions.effective_permissions).
    permissions = sorted(PERMISSION_CODES) if role.name == ADMIN_ROLE else role.permissions
    return RoleDetail(
        name=role.name, label=role.label, is_system=role.is_system, user_count=role.user_count,
        permissions=permissions,
    )


def _validation_error(message: str) -> Response:
    if message in CONFLICT_CODE_OF_MESSAGE:
        return error_response(409, CONFLICT_CODE_OF_MESSAGE[message], message)
    return field_error_response({FIELD_OF_MESSAGE[message]: message})


def _check_role(
    conn: psycopg.Connection[DictRow], *, label: str, permissions: list[str], role_name: str | None = None
) -> tuple[list[str], str | None]:
    """The cleaned permission codes and the first failing rule's message:
    unknown codes first, then service.validate_role."""
    error = service.validate_permission_codes(conn, permissions)
    if error:
        return [], error
    cleaned = service.clean_permissions(conn, permissions)
    return cleaned, service.validate_role(conn, label=label, permissions=cleaned, role_name=role_name)


@permissions_bp.get(
    "",
    summary="Every permission in the catalog by code and label, in display order",
    responses={200: PermissionList, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(PERMISSION)
def list_permissions() -> Response:
    with db.get_conn() as conn:
        rows = repository.list_permissions(conn)
    items = [PermissionOut(code=p.code, label=p.label) for p in rows]
    return jsonify(PermissionList(items=items).model_dump())


@bp.get(
    "",
    summary="Every role with its label and counts, system roles first, then by label",
    responses={200: RoleList, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(PERMISSION)
def list_roles() -> Response:
    with db.get_conn() as conn:
        rows = repository.list_roles(conn)
    items = [
        RoleOut(
            name=r.name, label=r.label, is_system=r.is_system, user_count=r.user_count,
            permission_count=len(PERMISSION_CODES) if r.name == ADMIN_ROLE else len(r.permissions),
        )
        for r in rows
    ]
    return jsonify(RoleList(items=items).model_dump())


@bp.post(
    "",
    summary="Create a custom role with a label and permissions",
    responses={
        201: RoleDetail, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 409: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body("RoleCreate")},
)
@permission_required(PERMISSION)
def create_role() -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        body = RoleCreate.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    label = body.label.strip()
    name = service.new_role_name()
    try:
        with db.get_conn() as conn:
            permissions, error = _check_role(conn, label=label, permissions=body.permissions)
            if error:
                return _validation_error(error)
            repository.create_role(conn, name=name, label=label, permissions=permissions)
            conn.commit()
            role = repository.get_role(conn, name)
    except psycopg.errors.UniqueViolation:
        return _validation_error(service.MSG_DUPLICATE_ROLE_LABEL)
    assert role is not None, "the role was just created"

    current_app.logger.info("role created: by=%s role=%s", signed_in_user().username, name)
    response = jsonify(_role_detail(role).model_dump())
    response.status_code = 201
    return response


@bp.get(
    "/<name>",
    summary="One role with its permissions",
    responses={200: RoleDetail, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(PERMISSION)
def get_role(path: RolePath) -> Response:
    with db.get_conn() as conn:
        role = repository.get_role(conn, path.name)
    if role is None:
        return http_error_response(404)
    return jsonify(_role_detail(role).model_dump())


@bp.patch(
    "/<name>",
    summary="Change a role's label or permissions",
    responses={
        200: RoleDetail, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse,
        404: ErrorResponse, 409: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body("RoleUpdate")},
)
@permission_required(PERMISSION)
def update_role(path: RolePath) -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or any(value is None for value in data.values()):
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        changes = RoleUpdate.model_validate(data).model_dump(exclude_unset=True)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    name = path.name
    try:
        with db.get_conn() as conn:
            role = repository.get_role(conn, name)
            if role is None:
                return http_error_response(404)
            if role.name == ADMIN_ROLE:
                return error_response(409, "admin_role_read_only", MSG_ADMIN_READ_ONLY)
            label = changes["label"].strip() if "label" in changes else role.label
            if role.is_system and label != role.label:
                return field_error_response({"label": MSG_SYSTEM_ROLE_LABEL})
            permissions, error = _check_role(
                conn, label=label, permissions=changes.get("permissions", role.permissions), role_name=name
            )
            if error:
                return _validation_error(error)
            repository.update_role(conn, name, label=label, permissions=permissions)
            if set(permissions) != set(role.permissions):
                for user in repository.list_users_with_role(conn, name):
                    refresh_tokens.revoke_user(conn, user.id)
            conn.commit()
            updated = repository.get_role(conn, name)
    except psycopg.errors.UniqueViolation:
        return _validation_error(service.MSG_DUPLICATE_ROLE_LABEL)
    assert updated is not None, "the role was just updated"

    current_app.logger.info("role updated: by=%s role=%s", signed_in_user().username, name)
    return jsonify(_role_detail(updated).model_dump())


@bp.delete(
    "/<name>",
    summary="Delete a custom role no user holds",
    responses={204: None, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse, 409: ErrorResponse},
)
@permission_required(PERMISSION)
def delete_role(path: RolePath) -> Response:
    name = path.name
    try:
        with db.get_conn() as conn:
            role = repository.get_role(conn, name)
            if role is None:
                return http_error_response(404)
            error = service.validate_role_delete(role)
            if error:
                return _validation_error(error)
            repository.delete_role(conn, name)
            conn.commit()
    except psycopg.errors.ForeignKeyViolation:
        return _validation_error(service.MSG_DELETE_ROLE_IN_USE)

    current_app.logger.info("role deleted: by=%s role=%s", signed_in_user().username, name)
    return Response(status=204)
