"""/api/dashboard -- what the *Inicio* screen shows, in one read-only request.

Any signed-in user may call it: app/dashboard/service.py computes only the
blocks and KPIs the access token's permissions open, and the rest are left out
of the body (`{}` for a user with none). "Today" is the Colombia day, taken
once per request. Every response is `Cache-Control: no-store`.

It only reads, so the X-Requested-With check (app/shared/api.py) never applies.
See docs/WEB.md, "API", "Domain API pattern".
"""

from __future__ import annotations

from datetime import datetime

from flask import Response, jsonify
from flask_openapi3 import APIBlueprint, Tag

from app.dashboard import service
from app.dashboard.schemas import DashboardOut
from app.shared import db
from app.shared.api import ErrorResponse
from app.shared.auth import authenticated, signed_in_user
from app.shared.timezones import BOGOTA_TZ

bp = APIBlueprint("dashboard_api", __name__, url_prefix="/api/dashboard", abp_tags=[Tag(name="dashboard")])


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


@bp.get(
    "",
    summary="The home dashboard: only the blocks and KPIs the user's permissions open",
    responses={200: DashboardOut, 401: ErrorResponse},
)
@authenticated
def get_dashboard() -> Response:
    with db.get_conn() as conn:
        dashboard = service.build_dashboard(conn, signed_in_user().perms, datetime.now(BOGOTA_TZ).date())
    # exclude_unset leaves out the blocks the user may not see, and keeps the
    # nulls inside the others.
    return jsonify(dashboard.model_dump(mode="json", exclude_unset=True))
