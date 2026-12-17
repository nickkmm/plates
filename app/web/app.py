"""Flask app — plate production: form-based registration, review, inventory.

This module only creates the `app` object, configures it, registers each
domain's blueprint, and holds the 2 routes too small to earn their own
blueprint (/  and /healthz). The actual routes live in the domain packages.
In app/declarations/:
  routes.py        -- GET /declaraciones, GET /declaraciones/<id>[/file/<kind>],
                      POST /declaraciones/<id>/approve|reject (review of the
                      sworn declarations from the public form)
  public_routes.py -- GET/POST /declaracion (PUBLIC sworn-declaration
                      form, no login; 503 until Turnstile is configured)
  public_api.py    -- GET /api/public/declaration-form,
                      POST /api/public/declarations (the same form as a
                      PUBLIC JSON API; both run submission.py)
and in app/orders/routes/:
  ingest.py        -- GET/POST /ingest, GET/POST /ingest/pdf (the
                      "Registrar" form, by hand or pre-filled from an
                      uploaded pedido PDF)
  records.py       -- GET /records, GET /records/<id>,
                      POST /records/<id>/save, POST /records/search-pdf,
                      POST /records/delete
  review.py        -- GET /review, POST /review/update|resolve|delete
and in app/auth/ (the users and roles screens are the Next.js /users
and /users/roles):
  routes.py        -- POST /logout (the login page /login is the Next.js
                      screen behind the proxy)
  api.py           -- POST /api/auth/login|refresh|logout, GET /api/auth/me
                      (the JSON auth API: httpOnly token cookies)
  users_api.py     -- GET/POST /api/users, GET/PATCH /api/users/<id>,
                      PUT /api/users/<id>/password (the JSON users API)
  roles_api.py     -- GET/POST /api/roles, GET/PATCH/DELETE /api/roles/<name>,
                      GET /api/permissions (the JSON roles and
                      permissions API)
app/production/api.py serves /api/production-orders for the Next.js /production
screen (the board and its order panel; nginx redirects the old
/produccion/<id> detail to /production?order=<id>),
app/cash_summary/api.py serves /api/cash-summary and its PDF for the Next.js
/cash-summary screen (/cuadre is no longer a Flask route; nginx redirects it),
and app/customers/api.py serves /api/customers, the JSON API of the customers
screen, which is the Next.js front end (/customers is no longer a Flask route).
Likewise app/pricing/api.py serves /api/plate-type-prices for the Next.js
/prices screen (the old Flask tariff editor is gone; nginx redirects its URL),
and app/inventory/api.py serves /api/inventory and /api/blank-preparations
for the Next.js /inventory screen (/inventory is no longer a Flask route).
app/declarations/api.py serves /api/declarations: the staff review list,
detail and update (approve, reject, notarized) and the declaration file
downloads under /api/declarations/<id>/ (files, card photos, PDF and photos ZIP), and
app/orders/api.py serves the orders API under /api/orders (list, detail,
Excel export, creation, edit and deletion); app/orders/drafts_api.py serves
/api/order-drafts (an uploaded pedido or an approved declaration as a draft
order) and /api/plate-lookups (the orders holding each plate of a pedido), and
app/orders/plates_api.py serves /api/plates (the possible duplicates, and the
edit, review mark and deletion of a plate, shared with /review).
app/dashboard/api.py serves /api/dashboard for the Next.js home screen
*Inicio* (`/`), each block only with its permission.

All routes except /logout, /healthz, /declaracion,
/api/public/declaration-form, /api/public/declarations,
/api/auth/login|refresh|logout and /api/auth/refresh/continue|logout/continue
require a logged-in user, read from the JWT in the `access_token` cookie with
no database read. Each one requires one permission code of the user's
roles -- see app.shared.auth.permission_required and app/auth/permissions.py. `/` only
requires a logged-in user (app.shared.auth.authenticated), as /api/dashboard
does. Behind the proxy it is the Next.js *Inicio*; Flask's own index(), reached
only when Flask runs alone, sends the user to the first nav entry they may
open (app/web/navigation.py), or answers a 403 page when their role has no
permissions.

Every POST/PUT/PATCH/DELETE also needs a valid CSRF token (Flask-WTF
CSRFProtect, app/web/csrf.py); a missing or invalid one answers the 400 page
csrf_error.html. /declaracion checks it by hand, after raising its own body
cap. See docs/WEB.md, "CSRF protection". The JSON API blueprints are exempt:
every POST/PUT/PATCH/DELETE under /api/ must send X-Requested-With:
XMLHttpRequest instead (app/shared/api.py, docs/WEB.md, "JSON API (`/api`)").

Every 404 (an unknown URL or an abort(404)) answers the standalone Spanish
page not_found.html, with no nav and no database lookup. Under /api/, every
error answers JSON instead (app/shared/api.py).

`app` is a flask-openapi3 `OpenAPI` app ("plates API"): the APIBlueprints
(app/auth/api.py) describe their endpoints, and `python -m app.openapi_export`
writes that contract to openapi.json at the repo root (committed; a test fails
when it is stale). The Jinja blueprints stay plain Flask blueprints, outside
the contract. Swagger UI is served at /api/docs only with OPENAPI_DOCS=1 (never
in production); otherwise no doc route exists and /api/docs is the JSON 404.
See docs/WEB.md, "API".
"""

from __future__ import annotations

import logging
import os

import sentry_sdk
from flask import Response, make_response, redirect, render_template, request, url_for
from flask_openapi3 import Info, OpenAPI
from flask_wtf.csrf import CSRFError
from sentry_sdk.integrations.flask import FlaskIntegration

from app.auth.api import bp as auth_api_bp
from app.auth.roles_api import bp as roles_api_bp
from app.auth.roles_api import permissions_bp as permissions_api_bp
from app.auth.routes import bp as auth_routes_bp
from app.auth.users_api import bp as users_api_bp
from app.cash_summary.api import bp as cash_summary_api_bp
from app.customers.api import bp as customers_api_bp
from app.dashboard.api import bp as dashboard_api_bp
from app.declarations.api import bp as declarations_api_bp
from app.declarations.public_api import bp as public_declarations_api_bp
from app.declarations.public_routes import bp as public_declaration_bp
from app.declarations.routes import bp as declarations_bp
from app.inventory.api import bp as inventory_api_bp
from app.orders.api import bp as orders_api_bp
from app.orders.drafts_api import bp as order_drafts_api_bp
from app.orders.plates_api import bp as plates_api_bp
from app.orders.routes.ingest import bp as ingest_bp
from app.orders.routes.records import bp as records_bp
from app.orders.routes.review import bp as review_bp
from app.pricing.api import bp as pricing_api_bp
from app.production.api import bp as production_api_bp
from app.production.service import PRODUCTION_STATUS_LABELS
from app.shared.api import http_error_response, init_api, is_api_request
from app.shared.auth import authenticated, current_user, has_permission
from app.shared.timezones import format_bogota, utc_now
from app.web.csrf import csrf
from app.web.helpers import format_cop
from app.web.navigation import NAV_ITEMS, landing_url, nav_url

# Sentry: only if SENTRY_DSN is set, so dev/local/tests never send anything.
_SENTRY_DSN = os.environ.get("SENTRY_DSN")
if _SENTRY_DSN:
    sentry_sdk.init(dsn=_SENTRY_DSN, integrations=[FlaskIntegration()])


class _PlatesOpenAPI(OpenAPI):
    """OpenAPI without flask-openapi3's validation-error response: the library
    adds a 422 to every operation, but no view uses its request validation, so
    the app never answers 422."""

    def generate_spec_json(self) -> None:
        super().generate_spec_json()
        for path_item in self.spec_json["paths"].values():
            for operation in path_item.values():
                operation["responses"].pop(self.validation_error_status, None)
        self.spec_json["components"]["schemas"].pop(self.validation_error_model.__name__, None)


# Swagger UI and the served spec only with OPENAPI_DOCS=1 (local development);
# unset in production, so no doc route is registered at all.
_OPENAPI_DOCS = os.environ.get("OPENAPI_DOCS", "") == "1"
app = _PlatesOpenAPI(
    __name__, info=Info(title="plates API", version="1.0.0"), doc_ui=_OPENAPI_DOCS, doc_prefix="/api/docs"
)
if _OPENAPI_DOCS:
    # /api/docs/ is the library's UI picker; /api/docs opens Swagger UI itself.
    app.add_url_rule("/api/docs", "openapi_swagger_ui", lambda: redirect("/api/docs/swagger"))

# Flask's own default log handler (added lazily the first time app.logger is
# used) only emits WARNING and above -- INFO-level activity logging (login,
# order creation, record save; see the blueprints that call
# current_app.logger.info) would otherwise be silently dropped. This is the
# ONLY thing that makes those visible in `docker logs`/Dozzle; gunicorn's own
# error log (stderr, level INFO by default) is what actually carries them
# through to the container's stdout/stderr, since Flask logs to
# request.environ["wsgi.errors"] inside a request.
app.logger.setLevel(logging.INFO)

# Session signing key — required so cookies can't be forged. Generate one with:
#   python -c "import secrets; print(secrets.token_hex(32))"
SECRET_KEY = os.environ.get("SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError(
        "SECRET_KEY env var is required. Generate one with: "
        'python -c "import secrets; print(secrets.token_hex(32))"'
    )
app.secret_key = SECRET_KEY

# Access-token signing key (JWT, HS256): dedicated, never SECRET_KEY. The
# token module in app/shared reads it on every call; it is required here so
# the app refuses to start without it. Generate one the same way as SECRET_KEY.
if not os.environ.get("JWT_SECRET"):
    raise RuntimeError(
        "JWT_SECRET env var is required. Generate one with: "
        'python -c "import secrets; print(secrets.token_hex(32))"'
    )
csrf.init_app(app)
# The JSON API checks X-Requested-With instead (app/shared/api.py).
csrf.exempt(auth_api_bp)
csrf.exempt(cash_summary_api_bp)
csrf.exempt(customers_api_bp)
csrf.exempt(dashboard_api_bp)
csrf.exempt(declarations_api_bp)
csrf.exempt(public_declarations_api_bp)
csrf.exempt(pricing_api_bp)
csrf.exempt(inventory_api_bp)
csrf.exempt(orders_api_bp)
csrf.exempt(order_drafts_api_bp)
csrf.exempt(plates_api_bp)
csrf.exempt(production_api_bp)
csrf.exempt(users_api_bp)
csrf.exempt(roles_api_bp)
csrf.exempt(permissions_api_bp)
init_api(app)

app.register_api(auth_api_bp)
app.register_api(cash_summary_api_bp)
app.register_api(customers_api_bp)
app.register_api(dashboard_api_bp)
app.register_api(declarations_api_bp)
app.register_api(public_declarations_api_bp)
app.register_api(pricing_api_bp)
app.register_api(inventory_api_bp)
app.register_api(orders_api_bp)
app.register_api(order_drafts_api_bp)
app.register_api(plates_api_bp)
app.register_api(production_api_bp)
app.register_api(users_api_bp)
app.register_api(roles_api_bp)
app.register_api(permissions_api_bp)
app.register_blueprint(auth_routes_bp)
app.register_blueprint(declarations_bp)
app.register_blueprint(ingest_bp)
app.register_blueprint(public_declaration_bp)
app.register_blueprint(records_bp)
app.register_blueprint(review_bp)

# Mark the session cookie Secure only behind HTTPS (set COOKIE_SECURE=1 in
# production). Off by default so local plain-HTTP dev still works. The API's
# token cookies (app/auth/login.py) read the same flag from COOKIE_SECURE.
_COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "").strip().lower() in ("1", "true", "yes")
app.config.update(
    COOKIE_SECURE=_COOKIE_SECURE,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=_COOKIE_SECURE,
    # Public /declaracion: PDF (<=10 MB) + two PNG signatures as data URLs
    # (~270 KB each). Werkzeug 3.1 caps non-file form fields at 500 KB by
    # default, which would reject a gestor submission.
    MAX_CONTENT_LENGTH=12 * 1024 * 1024,
    MAX_FORM_MEMORY_SIZE=2 * 1024 * 1024,
    # The session only holds the CSRF token, which lives for the browser
    # session, so a slow form or /declaracion is never rejected.
    WTF_CSRF_TIME_LIMIT=None,
)


@app.errorhandler(CSRFError)
def _csrf_error(_exc: CSRFError) -> Response:
    """Missing or invalid CSRF token: a standalone Spanish page with a link
    back to the public form or to `/`. Rendered straight from the Jinja
    environment, skipping the context processors, so it never looks up the
    user or their permissions in the database."""
    back_url = "/declaracion" if request.path == "/declaracion" else url_for("index")
    body = app.jinja_env.get_template("csrf_error.html").render(back_url=back_url)
    response = make_response(body, 400)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.errorhandler(404)
def _not_found(_exc: Exception) -> Response:
    """Unknown URL or abort(404): a standalone Spanish page with a link back
    to the public form (a visitor without an access token under /declaracion) or to
    `/`. Like _csrf_error it skips the context processors and never shows
    the request or the abort() message. Under /api/ it answers the JSON
    error instead (app/shared/api.py)."""
    if is_api_request():
        return http_error_response(404)
    on_public_form = request.path == "/declaracion" or request.path.startswith("/declaracion/")
    back_url = "/declaracion" if on_public_form and current_user() is None else url_for("index")
    body = app.jinja_env.get_template("not_found.html").render(back_url=back_url)
    response = make_response(body, 404)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.context_processor
def _inject_permissions() -> dict:
    """Expose `can(code)` (has_permission) and `nav_items` (the
    NAV_ITEMS entries the user may open) to templates, so they gate links and
    edit/delete UI on the same permission the route checks, and
    `token_seconds_left`, the seconds left on the access token, for the
    freshness script of _nav.html. Everything comes from the access token, never
    the database; without one `can` is False, `nav_items` is empty and
    `token_seconds_left` is 0."""
    user = current_user()
    nav_items = [item for item in NAV_ITEMS if has_permission(item[2])]
    seconds_left = max(0, int((user.expires_at - utc_now()).total_seconds())) if user is not None else 0
    return {
        "can": has_permission, "nav_items": nav_items, "nav_url": nav_url, "token_seconds_left": seconds_left,
    }


app.jinja_env.filters["cop"] = format_cop
app.jinja_env.filters["bogota"] = format_bogota
# The production-status labels, for _production_badge.html on every screen.
app.jinja_env.globals["production_status_labels"] = PRODUCTION_STATUS_LABELS


@app.get("/", doc_ui=False)
@authenticated
def index():
    landing = landing_url()
    if landing == url_for("index"):
        return render_template("no_permissions.html"), 403
    return redirect(landing)


@app.get("/healthz", doc_ui=False)
def healthz():
    return {"status": "ok"}
