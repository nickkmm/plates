"""/customers -- admin-only screen to view and fix a customer's own stored
attributes (Fase 6).

Everywhere else in the app (ingestion.py, record_save, /ingest's own
resolve_or_create_customer call) only ever resolves/creates a customer by
name, or fills in a still-NULL attribute (repository.resolve_or_create_customer's
COALESCE, see its docstring) -- this is the one place a person can
knowingly overwrite what's already stored, e.g. fixing a typo or filling
in one of the 191 customers the pre-POS historical backfill left with
every attribute NULL (see docs/DATABASE.md).

@permission_required("customers.manage"), seeded for admin only, like /precios
-- master data, not order/payment capture, so 'point_of_sale' doesn't get it.

The edit rules (name required and canonicalized, closed vocabularies, which
fields apply to each type, unique name) are app/customers/service.py's, shared
with the JSON API (app/customers/api.py).
"""

from __future__ import annotations

from flask import Blueprint, redirect, render_template, request, url_for

from app.customers import repository, service
from app.shared import db
from app.shared.auth import permission_required
from app.shared.normalize import (
    CUSTOMER_TYPES,
    DOCUMENT_RELATIONS,
    DOCUMENT_TYPES,
)

bp = Blueprint("customers", __name__)

# customers column -> the edit form's field (the 'cliente' fieldset's names).
_FORM_FIELDS = {
    "name": "name", "type": "customer_type", "document_type": "customer_document_type",
    "document_number": "customer_document_number", "document_relation": "customer_document_relation",
    "phone": "customer_phone", "email": "customer_email", "address": "customer_address",
    "neighborhood": "customer_neighborhood", "municipality": "customer_municipality",
}


@bp.get("/customers")
@permission_required("customers.manage")
def customers():
    query = (request.args.get("q") or "").strip()
    with db.get_conn() as conn:
        rows = repository.list_customers(conn)
    if query:
        needle = query.upper()
        rows = [c for c in rows if needle in c.name.upper()]
    return render_template("customers.html", rows=rows, query=query)


@bp.get("/customers/<int:customer_id>")
@permission_required("customers.manage")
def customer_detail(customer_id: int):
    with db.get_conn() as conn:
        customer = repository.get_customer(conn, customer_id)
        cards = repository.list_ownership_cards_for_customer(conn, customer_id) if customer else []
    if customer is None:
        return redirect(url_for("customers.customers"))
    return render_template(
        "customer_detail.html", customer=customer, cards=cards,
        customer_types=CUSTOMER_TYPES, document_types=DOCUMENT_TYPES,
        document_relations=DOCUMENT_RELATIONS,
    )


@bp.post("/customers/<int:customer_id>")
@permission_required("customers.manage")
def customer_save(customer_id: int):
    def _rerender(error: str):
        with db.get_conn() as conn:
            customer = repository.get_customer(conn, customer_id)
            cards = repository.list_ownership_cards_for_customer(conn, customer_id)
        return render_template(
            "customer_detail.html", customer=customer, cards=cards, error=error,
            customer_types=CUSTOMER_TYPES, document_types=DOCUMENT_TYPES,
            document_relations=DOCUMENT_RELATIONS,
        ), 400

    # The form overwrites every field: one it doesn't send (a disabled input) is cleared.
    changes = {column: request.form.get(field) for column, field in _FORM_FIELDS.items()}
    try:
        with db.get_conn() as conn:
            service.update_customer(conn, customer_id, changes)
            conn.commit()
    except service.CustomerNotFoundError:
        return redirect(url_for("customers.customers"))
    except service.CustomerValidationError as exc:
        return _rerender(" ".join(exc.fields.values()))
    except service.CustomerNameExistsError as exc:
        return _rerender(exc.message)

    return redirect(url_for("customers.customer_detail", customer_id=customer_id))
