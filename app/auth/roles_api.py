"""/api/roles -- the JSON roles API: for now only the read-only list of every
role, by name and label, which the Next.js /users screen needs for its role
checkboxes, its role filter and its role labels. The roles admin screen
(/usuarios/roles, app/auth/admin_routes.py) stays Flask.

Needs users.manage. Every response is `Cache-Control: no-store`. The
blueprint is exempt from Flask-WTF CSRF (app/web/app.py), like the users API.
See docs/WEB.md, "API", "Roles endpoints".
"""

from __future__ import annotations

from flask import Response, jsonify
from flask_openapi3 import APIBlueprint, Tag

from app.auth import repository
from app.auth.schemas import RoleList, RoleOut
from app.shared import db
from app.shared.api import ErrorResponse
from app.shared.auth import permission_required

bp = APIBlueprint("roles_api", __name__, url_prefix="/api/roles", abp_tags=[Tag(name="roles")])


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


@bp.get(
    "",
    summary="Every role by name and label, system roles first, then by label",
    responses={200: RoleList, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required("users.manage")
def list_roles() -> Response:
    with db.get_conn() as conn:
        rows = repository.list_roles(conn)
    return jsonify(RoleList(items=[RoleOut(name=r.name, label=r.label) for r in rows]).model_dump())
