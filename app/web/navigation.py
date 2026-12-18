"""The nav bar's entries, in display order, each gated by one permission code.

_nav.html renders the entries the current user's permissions open (the
`nav_items` context variable in app.py), and landing_url() sends a user
to the first of them. The home screen, *Inicio* (`/`), is Next.js and is not
listed here. An entry's target is a Flask endpoint, or a literal
path for a screen the Next.js front end serves (nav_url()).
"""

from __future__ import annotations

from collections.abc import Iterable

from flask import url_for

from app.shared.auth import has_permission

# (endpoint or path, label, permission, active_endpoints). Later tasks append
# their screens' entries here.
NAV_ITEMS: list[tuple[str, str, str, tuple[str, ...]]] = [
    # The Next.js point of sale (frontend/src/app/(app)/orders/new).
    ("/orders/new", "Registrar", "orders.capture", ()),
    # The Next.js cash summary (frontend/src/app/(app)/cash-summary).
    ("/cash-summary", "Cuadre", "cash_summary.view", ()),
    # The Next.js declarations review (frontend/src/app/(app)/declarations).
    ("/declarations", "Declaraciones", "declarations.review", ()),
    # The Next.js production board (frontend/src/app/(app)/production).
    ("/production", "Producción", "production.view", ()),
    # The Next.js duplicates review (frontend/src/app/(app)/orders/duplicates).
    ("/orders/duplicates", "Revisión", "duplicates.review", ()),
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
    """The first screen a user may open after *Inicio*: the first NAV_ITEMS
    entry their permissions open, in the order of LANDING_ORDER in
    frontend/src/features/shell/nav.ts. Behind the proxy `/` is the Next.js
    *Inicio*; Flask's index() uses this when it runs alone. With none, `/` -- which answers
    the 403 "no permissions" page itself instead of redirecting again, so
    there is no redirect loop. `permissions` defaults to the request's access
    token."""
    allowed = has_permission if permissions is None else set(permissions).__contains__
    for endpoint, _label, permission, _active in NAV_ITEMS:
        if allowed(permission):
            return nav_url(endpoint)
    return url_for("index")
