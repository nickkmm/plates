"""/produccion/<id> -- the read-only order detail: the order, its plates, its
status history and the declarations linked to it, without prices, payment,
receipt, the signature or the notarized PDF. The production board is the
Next.js /production screen (frontend/src/features/production), which moves
orders through the /api/production-orders JSON API (api.py); this page has no
state buttons.

`production.view` opens the detail and the photos. The photos are served by
routes of their own that check the declaration is linked to the order (and
the card to the declaration); no route here serves the signature or the PDF.

The Spanish status labels (PRODUCTION_STATUS_LABELS) are the ones every
screen shows: app.py exposes them to templates, where
_production_badge.html renders the `prod-<status>` badge.
"""

from __future__ import annotations

from typing import Any

from flask import Blueprint, abort, render_template

from app.declarations import repository as declarations_repository
from app.declarations.repository import REASON_LOSS
from app.declarations.service import CARD_PHOTO_SIDES, FILE_KINDS, ID_PHOTO_KINDS
from app.orders import repository as orders_repository
from app.production import repository
from app.production.repository import (
    STATUS_DELIVERED,
    STATUS_IN_PROGRESS,
    STATUS_PENDING,
    STATUS_READY,
)
from app.shared import db
from app.shared.auth import permission_required
from app.shared.normalize import inventory_category
from app.shared.uploads import send_stored_file

bp = Blueprint("production", __name__)

PRODUCTION_STATUS_LABELS = {
    STATUS_PENDING: "Por realizar",
    STATUS_IN_PROGRESS: "En realización",
    STATUS_READY: "Lista para entregar",
    STATUS_DELIVERED: "Entregada",
}


def _render_detail(order_id: int):
    with db.get_conn() as conn:
        order, plates = orders_repository.order_detail(conn, order_id)
        status = repository.get_production_status(conn, order_id)
        if order is None or status is None:
            abort(404)
        events = repository.list_production_events(conn, order_id)
        declarations: list[dict[str, Any]] = [
            {
                "d": declaration,
                "declarant": declaration.submitted_data.get("declarant") or {},
                "cards": declarations_repository.list_declaration_cards(conn, declaration.id),
            }
            for declaration in declarations_repository.list_declarations_by_production_order(conn, order_id)
        ]
    return render_template(
        "production_detail.html", order=order, status=status, events=events,
        plates=[{**p, "material": inventory_category(p["plate_type"])} for p in plates],
        order_voided=any(p["is_voided"] for p in plates), declarations=declarations,
        loss_reason=REASON_LOSS,
    )


@bp.get("/produccion/<int:order_id>")
@permission_required("production.view")
def order_detail(order_id: int):
    return _render_detail(order_id)


def _linked_declaration(conn, order_id: int, declaration_id: int) -> declarations_repository.DeclarationRecord:
    """The declaration, only when it is linked to this order (404 otherwise)."""
    declaration = declarations_repository.get_declaration(conn, declaration_id)
    if declaration is None or declaration.production_order_id != order_id:
        abort(404)
    return declaration


@bp.get("/produccion/<int:order_id>/declarations/<int:declaration_id>/file/<kind>")
@permission_required("production.view")
def declaration_file(order_id: int, declaration_id: int, kind: str):
    """A cédula photo of a declaration linked to the order."""
    if kind not in ID_PHOTO_KINDS:
        abort(404)
    attribute, mimetype = FILE_KINDS[kind]
    with db.get_conn() as conn:
        declaration = _linked_declaration(conn, order_id, declaration_id)
    return send_stored_file(getattr(declaration, attribute), mimetype)


@bp.get("/produccion/<int:order_id>/declarations/<int:declaration_id>/cards/<int:card_id>/photo/<side>")
@permission_required("production.view")
def declaration_card_photo(order_id: int, declaration_id: int, card_id: int, side: str):
    """A card photo (front, back or used plates) of a declaration linked to
    the order."""
    attribute = CARD_PHOTO_SIDES.get(side)
    if attribute is None:
        abort(404)
    with db.get_conn() as conn:
        _linked_declaration(conn, order_id, declaration_id)
        cards = declarations_repository.list_declaration_cards(conn, declaration_id)
    card = next((c for c in cards if c.id == card_id), None)
    if card is None:
        abort(404)
    return send_stored_file(getattr(card, attribute), None)
