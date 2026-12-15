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
    # The Next.js production board (frontend/src/app/(app)/production); the
    # Flask order detail still highlights it.
    ("/production", "Producción", "production.view", ("production.order_detail",)),
    ("review.review", "Revisión", "duplicates.review", ("review.review",)),
    # The Next.js inventory, prices, customers and users screens
    # (frontend/src/app/(app)/inventory, prices, customers and users).
    ("/inventory", "Inventario", "inventory.manage", ()),
    ("/prices", "Precios", "pricing.manage", ()),
    ("/customers", "Clientes", "customers.manage", ()),
    ("/users", "Usuarios", "users.manage", ()),
    # The Next.js orders list (frontend/src/app/(app)/orders); its Flask
    # bridges (the edit page and the search by file) still highlight it.
    (
        "/orders",
        "Pedidos",
        "records.view",
        ("records.record_edit", "records.records_search_pdf_page", "records.records_search_pdf"),
    ),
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
