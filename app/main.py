"""The Flask app: the JSON API under /api, plus /healthz. No HTML.

This module only creates the `app` object, configures it and registers each
domain's flask-openapi3 APIBlueprint; the routes live in the domain packages:
  app/auth/api.py            -- /api/auth (login, refresh, logout, me, the
                                password change; the httpOnly token cookies)
  app/auth/users_api.py      -- /api/users
  app/auth/roles_api.py      -- /api/roles and /api/permissions
  app/cash_summary/api.py    -- /api/cash-summary and its PDF
  app/customers/api.py       -- /api/customers
  app/dashboard/api.py       -- /api/dashboard (the Next.js home *Inicio*)
  app/declarations/api.py    -- /api/declarations (the staff review and the
                                declaration file downloads)
  app/declarations/public_api.py -- /api/public (the public sworn-declaration
                                form, no login; 503 until Turnstile is set up)
  app/inventory/api.py       -- /api/inventory and /api/blank-preparations
  app/orders/api.py          -- /api/orders
  app/orders/drafts_api.py   -- /api/order-drafts and /api/plate-lookups
  app/orders/plates_api.py   -- /api/plates (the duplicates review)
  app/portal/api.py          -- /api/portal (the customer portal: the portal
                                user's open pedido and its submit)
  app/pricing/api.py         -- /api/plate-type-prices
  app/production/api.py      -- /api/production-orders
Every screen is the Next.js front end (frontend/), behind the same proxy.

All routes except /healthz, /api/public/declaration-form,
/api/public/declarations and /api/auth/login|refresh|logout require a
logged-in user, read from the JWT in the `access_token` cookie with no
database read; without one they answer the JSON 401. Each one requires one permission
code of the user's roles -- see app.shared.auth.permission_required and
app/auth/permissions.py; /api/dashboard only requires a logged-in user
(app.shared.auth.authenticated). Both refuse a portal user's token (403
portal_user) and, while the user must change their password, every token
(403 password_change_required); /api/auth/me and PUT /api/auth/me/password
stay open to both. /api/portal admits only a portal user's token
(app.shared.auth.portal_required).

There is no Flask session and no CSRF token: every POST/PUT/PATCH/DELETE
under /api/ must send X-Requested-With: XMLHttpRequest, the API's CSRF
defence, and every error (under /api/ or not, an unknown URL included) answers
the JSON error body (app/shared/api.py, docs/WEB.md, "JSON API (`/api`)").

`app` is a flask-openapi3 `OpenAPI` app ("plates API"): the APIBlueprints
describe their endpoints, and `python -m app.openapi_export` writes that
contract to openapi.json at the repo root (committed; a test fails when it is
stale). Swagger UI is served at /api/docs only with OPENAPI_DOCS=1 (never in
production); otherwise no doc route exists and /api/docs is the JSON 404.
See docs/WEB.md, "API".
"""

from __future__ import annotations

import logging
import os

import sentry_sdk
from flask import redirect
from flask_openapi3 import Info, OpenAPI
from sentry_sdk.integrations.flask import FlaskIntegration

from app.auth.api import bp as auth_api_bp
from app.auth.roles_api import bp as roles_api_bp
from app.auth.roles_api import permissions_bp as permissions_api_bp
from app.auth.users_api import bp as users_api_bp
from app.cash_summary.api import bp as cash_summary_api_bp
from app.customers.api import bp as customers_api_bp
from app.customers.portal_users_api import bp as customer_portal_users_api_bp
from app.dashboard.api import bp as dashboard_api_bp
from app.declarations.api import bp as declarations_api_bp
from app.declarations.public_api import bp as public_declarations_api_bp
from app.inventory.api import bp as inventory_api_bp
from app.orders.api import bp as orders_api_bp
from app.orders.customer_pedidos import register_gateway
from app.orders.drafts_api import bp as order_drafts_api_bp
from app.orders.plates_api import bp as plates_api_bp
from app.orders.review_cases_api import bp as review_cases_api_bp
from app.portal.api import bp as portal_api_bp
from app.portal.staff_api import bp as customer_pedidos_api_bp
from app.portal.staff_service import PortalCustomerPedidoGateway
from app.pricing.api import bp as pricing_api_bp
from app.production.api import bp as production_api_bp
from app.shared.api import init_api
from app.shared.storage import get_storage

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

# Flask's signing key. Nothing uses a Flask session; it signs the anti-spam
# form token of the public declaration form (app/declarations/submission.py),
# so it is still required. Generate one with:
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
# File storage (app/shared/storage.py): an unknown STORAGE_BACKEND or a missing
# S3_* setting stops the app here, not at the first upload.
get_storage()
init_api(app)

app.register_api(auth_api_bp)
app.register_api(cash_summary_api_bp)
app.register_api(customers_api_bp)
app.register_api(customer_portal_users_api_bp)
app.register_api(dashboard_api_bp)
app.register_api(declarations_api_bp)
app.register_api(public_declarations_api_bp)
app.register_api(pricing_api_bp)
app.register_api(inventory_api_bp)
app.register_api(orders_api_bp)
app.register_api(order_drafts_api_bp)
app.register_api(plates_api_bp)
app.register_api(review_cases_api_bp)
app.register_api(portal_api_bp)
app.register_api(customer_pedidos_api_bp)
register_gateway(PortalCustomerPedidoGateway())
app.register_api(production_api_bp)
app.register_api(users_api_bp)
app.register_api(roles_api_bp)
app.register_api(permissions_api_bp)

# The token cookies (app/auth/login.py) are marked Secure only behind HTTPS
# (set COOKIE_SECURE=1 in production). Off by default so local plain-HTTP dev
# still works.
app.config.update(
    COOKIE_SECURE=os.environ.get("COOKIE_SECURE", "").strip().lower() in ("1", "true", "yes"),
    # The declaration API: the notarized PDF (<=10 MB) and the signature, a PNG
    # data URL in a text field (~270 KB). The public submission raises the
    # first cap for its photos (app/declarations/public_api.py).
    MAX_CONTENT_LENGTH=12 * 1024 * 1024,
    MAX_FORM_MEMORY_SIZE=2 * 1024 * 1024,
)


@app.get("/healthz", doc_ui=False)
def healthz():
    return {"status": "ok"}
