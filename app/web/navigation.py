"""The nav bar's entries, in display order, each gated by one permission code.

_nav.html renders the entries the current user's permissions open (the
`nav_items` context variable in app.py), and landing_url() sends a user
to the first of them. An entry's target is a Flask endpoint, or a literal
path for a screen the Next.js front end serves (nav_url()).
"""

from __future__ import annotations

from collections.abc import Iterable

from flask import url_for

from app.shared.auth import has_permission

# (endpoint or path, label, permission, active_endpoints). Later tasks append
# their screens' entries here.
NAV_ITEMS: list[tuple[str, str, str, tuple[str, ...]]] = [
    ("ingest.ingest", "Registrar", "orders.capture", ("ingest.ingest", "ingest.ingest_pdf")),
    (
        "cash_summary.cuadre",
        "Cuadre",
        "cash_summary.view",
        ("cash_summary.cuadre", "cash_summary.cuadre_pdf"),
    ),
    (
        "declarations.declarations",
        "Declaraciones",
        "declarations.review",
        ("declarations.declarations", "declarations.declaration_detail"),
    ),
    (
        "production.production",
        "Producción",
        "production.view",
        ("production.production", "production.order_detail"),
    ),
    ("review.review", "Revisión", "duplicates.review", ("review.review",)),
    ("inventory.inventory", "Inventario", "inventory.manage", ("inventory.inventory",)),
    # The Next.js prices and customers screens (frontend/src/app/(app)/prices
    # and customers).
    ("/prices", "Precios", "pricing.manage", ()),
    ("/customers", "Clientes", "customers.manage", ()),
    ("users.users", "Usuarios", "users.manage", ("users.users", "users.user_new", "users.user_edit")),
    ("records.records", "Registros", "records.view", ("records.records", "records.record_detail")),
]


def nav_url(target: str) -> str:
    """An entry's URL: a literal path as is, an endpoint through url_for."""
    return target if target.startswith("/") else url_for(target)


def landing_url(permissions: Iterable[str] | None = None) -> str:
    """Where a logged-in user lands with no specific ?next= target: the first
    NAV_ITEMS entry their permissions open. With none, `/` -- which answers
    the 403 "no permissions" page itself instead of redirecting again, so
    there is no redirect loop. `permissions` defaults to the request's access
    token."""
    allowed = has_permission if permissions is None else set(permissions).__contains__
    for endpoint, _label, permission, _active in NAV_ITEMS:
        if allowed(permission):
            return nav_url(endpoint)
    return url_for("index")
