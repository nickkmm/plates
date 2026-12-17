"""/declaraciones -- internal review screen for sworn declarations.

The public form (/declaracion) stores a declaration: ONE declarant (who signs
once) and 1..N ownership cards ("tarjetas de propiedad"), each with its own
reason, plate quantity, owner and review flags. EVERY declaration is stored as
`pending_review` (flags or not) and creates nothing until approved. This screen
is where the point of sale (the customer fills the form, staff only reviews)
reads what was declared, sees per card the real context behind each flag
(previous owner, last fabrication date, ...) and approves, rejects or reassigns
the declaration as a whole.

Each declaration shows ONE status badge, its derived stage
(repository.declaration_stage): Por revisar / Falta autenticación / Lista para pedido /
Atendida / Rechazada. The list's tabs (`?stage=`) filter by that stage.

Access: EVERY route is @permission_required("declarations.review") (seeded
for admin and point_of_sale); `reviewed_by`
records the access token's user. The read-only 'production' role gets 403 on
everything here: it handles identity documents and signatures. The flags
context (previous owner, fabrication dates) is shown ONLY here, never to the
anonymous submitter.

An approved declaration that no order has attended yet (production_order_id
NULL) shows a "Crear pedido" button on the detail page that opens
/ingest?declaration_id=N (the /ingest save marks it attended).

Notarization: when an approved declaration has at least one PÉRDIDA card, the
client must have it notarized first. Staff download the generated PDF
(GET .../pdf), hand it to the client and, when the client comes back with it
authenticated, mark it received (POST .../notarized; .../notarized/undo
reverts). Until then the "Crear pedido" button is replaced by a note and
/ingest refuses the declaration (see app.orders.service.check_declaration). Pure-DETERIORO
declarations are never gated, but the same PDF can still be downloaded as an
optional extra.
"""

from __future__ import annotations

import io
import re
from typing import Any

from flask import (
    Blueprint,
    abort,
    current_app,
    redirect,
    render_template,
    request,
    send_file,
    url_for,
)

from app.auth import repository
from app.customers import repository as customers_repository
from app.declarations import repository as declarations_repository
from app.declarations import service as decl
from app.declarations.pdf import build_declaration_pdf
from app.declarations.repository import (
    FLAG_CARD_DATA_MISMATCH,
    FLAG_CARD_OTHER_OWNER,
    FLAG_CUSTOMER_DOCUMENT_MISMATCH,
    FLAG_CUSTOMER_TYPE_MISMATCH,
    FLAG_PLATE_MADE_RECENTLY,
    REASON_DETERIORATION,
    REASON_LOSS,
    STAGE_ATTENDED,
    STAGE_AWAITING_NOTARIZATION,
    STAGE_READY,
    STAGE_REJECTED,
    STAGE_TO_REVIEW,
    STATUS_APPROVED,
    STATUS_PENDING_REVIEW,
    declaration_stage,
    requires_notarization,
)
from app.orders import repository as orders_repository
from app.production import repository as production_repository
from app.shared import db
from app.shared.auth import permission_required, signed_in_user
from app.shared.uploads import send_stored_file

bp = Blueprint("declarations", __name__)

# The single status badge of a declaration (see repository.declaration_stage).
STAGE_LABELS = {
    STAGE_TO_REVIEW: "Por revisar",
    STAGE_AWAITING_NOTARIZATION: "Falta autenticación",
    STAGE_READY: "Lista para pedido",
    STAGE_ATTENDED: "Atendida",
    STAGE_REJECTED: "Rechazada",
}
# Stage tabs: (query value, label, declarations_repository.list_declarations(stage=...)). "all" = no
# stage filter; the default tab is the first one (the work queue).
STAGE_FILTERS = (
    (STAGE_TO_REVIEW, "Por revisar", STAGE_TO_REVIEW),
    (STAGE_AWAITING_NOTARIZATION, "Falta autenticación", STAGE_AWAITING_NOTARIZATION),
    (STAGE_READY, "Lista para pedido", STAGE_READY),
    (STAGE_ATTENDED, "Atendidas", STAGE_ATTENDED),
    (STAGE_REJECTED, "Rechazadas", STAGE_REJECTED),
    ("all", "Todas", None),
)
# Reason filter: (query value, label, declarations_repository.list_declarations(reason=...)). Any
# card of the declaration having that reason matches.
REASON_FILTERS = (
    ("all", "Todos", None),
    ("loss", "Pérdida", REASON_LOSS),
    ("deterioration", "Deterioro", REASON_DETERIORATION),
)
FLAG_LABELS = {
    FLAG_PLATE_MADE_RECENTLY: "Placa reciente",
    FLAG_CARD_OTHER_OWNER: "Tarjeta de otro dueño",
    FLAG_CARD_DATA_MISMATCH: "Datos no cuadran",
    FLAG_CUSTOMER_TYPE_MISMATCH: "Tipo de cliente",
    FLAG_CUSTOMER_DOCUMENT_MISMATCH: "Documento distinto",
}
# Approve-form checkbox: reassign_<declaration_cards.id>.
_REASSIGN_FIELD = re.compile(r"reassign_(\d+)")
# Plates shown in the list's compact summary before collapsing into "+N".
SUMMARY_PLATES = 2


def _summarize(cards: list[declarations_repository.DeclarationCardRecord]) -> dict[str, Any]:
    """What the list shows for a declaration's cards (decl.summarize_cards):
    counts, total plates, a compact "ABC123 · DEF45G +3" and the reasons
    ("2 pérdida · 1 deterioro")."""
    summary = decl.summarize_cards(cards)
    shown = " · ".join(summary.plates[:SUMMARY_PLATES])
    if len(summary.plates) > SUMMARY_PLATES:
        shown += f" +{len(summary.plates) - SUMMARY_PLATES}"
    reasons = " · ".join(f"{r.count} {r.reason.lower()}" for r in summary.reasons)
    return {
        "card_count": summary.card_count,
        "plate_total": summary.plate_total,
        "plates": shown or "—",
        "reasons": reasons or "—",
        "has_loss": summary.has_loss,
        "flagged_numbers": summary.flagged_numbers,
    }


def _render_detail(
    declaration_id: int, *, error: str | None = None, reassign_ids: frozenset[int] = frozenset(),
):
    with db.get_conn() as conn:
        declaration = declarations_repository.get_declaration(conn, declaration_id)
        if declaration is None:
            return redirect(url_for("declarations.declarations"))
        gestor = customers_repository.get_customer(conn, declaration.gestor_id) if declaration.gestor_id else None
        card_records = declarations_repository.list_declaration_cards(conn, declaration_id)
        pending = declaration.status == STATUS_PENDING_REVIEW
        stage = declaration_stage(declaration, card_records)
        attended_order: dict[str, Any] | None = None
        production_status: str | None = None
        if declaration.production_order_id is not None:
            attended_order, _plates = orders_repository.order_detail(conn, declaration.production_order_id)
            production_status = production_repository.get_production_status(conn, declaration.production_order_id)
        needs_notary = declaration.status == STATUS_APPROVED and requires_notarization(card_records)
        received_user = (
            repository.get_user_by_id(conn, declaration.notarized_received_by)
            if declaration.notarized_received_by is not None else None
        )
        submitted_cards = declaration.submitted_data.get("cards") or []
        cards: list[dict[str, Any]] = []
        for card in card_records:
            submitted = submitted_cards[card.position] if card.position < len(submitted_cards) else {}
            cards.append({
                "record": card,
                "number": card.position + 1,
                # "Perdí mis placas": the client declared there are no used plates to photograph
                "plates_lost": bool(submitted.get("plates_lost")) and not card.used_plates_photo_path,
                "flag_details": decl.flag_details(conn, declaration, card, card_records) if pending else [],
                "customer": customers_repository.get_customer(conn, card.customer_id) if card.customer_id else None,
                "ownership_card": (
                    customers_repository.get_ownership_card(conn, card.ownership_card_id) if card.ownership_card_id else None
                ),
                "can_reassign": pending and FLAG_CARD_OTHER_OWNER in card.review_flags,
            })
    page = render_template(
        "declaration_detail.html", d=declaration, declarant=decl.declarant_data(declaration), gestor=gestor,
        cards=cards, flagged_cards=[c for c in cards if c["record"].review_flags],
        plate_total=sum(c["record"].plate_quantity for c in cards),
        flag_labels=FLAG_LABELS, stage=stage, stage_labels=STAGE_LABELS,
        error=error, pending_status=STATUS_PENDING_REVIEW, approved_status=STATUS_APPROVED, reassign_ids=reassign_ids,
        attended_order=attended_order, production_status=production_status,
        needs_notary=needs_notary, notary_received=declaration.notarized_received_at is not None,
        notary_received_by=received_user.username if received_user else None,
        loss_reason=REASON_LOSS,
    )
    return (page, 400) if error else page


@bp.get("/declaraciones")
@permission_required("declarations.review")
def declarations():
    stage_values = {value: stage for value, _, stage in STAGE_FILTERS}
    stage_filter = request.args.get("stage") or STAGE_TO_REVIEW
    if stage_filter not in stage_values:
        stage_filter = STAGE_TO_REVIEW
    reason_values = {value: reason for value, _, reason in REASON_FILTERS}
    reason_filter = decl.parse_reason_filter(request.args.get("reason")) or decl.REASON_ALL
    query = (request.args.get("q") or "").strip()
    with db.get_conn() as conn:
        records = declarations_repository.list_declarations(
            conn, stage=stage_values[stage_filter], query=query or None,
            reason=reason_values[reason_filter],
        )
        pending_count = len(declarations_repository.list_declarations(conn, stage=STAGE_TO_REVIEW))
        cards_by_declaration = declarations_repository.list_cards_for_declarations(conn, [d.id for d in records])
        production_statuses = production_repository.production_statuses_for_orders(
            conn, {d.production_order_id for d in records if d.production_order_id is not None},
        )
    rows = []
    for d in records:
        cards = cards_by_declaration[d.id]
        rows.append({
            "d": d, "declarant": decl.declarant_data(d), "summary": _summarize(cards),
            "stage": declaration_stage(d, cards),
            "production_status": (
                production_statuses.get(d.production_order_id) if d.production_order_id is not None else None
            ),
        })
    return render_template(
        "declarations.html", rows=rows, query=query, stage_filter=stage_filter,
        stage_filters=STAGE_FILTERS, pending_count=pending_count, flag_labels=FLAG_LABELS,
        stage_labels=STAGE_LABELS,
        reason_filter=reason_filter, reason_filters=REASON_FILTERS,
    )


@bp.get("/declaraciones/<int:declaration_id>")
@permission_required("declarations.review")
def declaration_detail(declaration_id: int):
    return _render_detail(declaration_id)


@bp.get("/declaraciones/<int:declaration_id>/file/<kind>")
@permission_required("declarations.review")
def declaration_file(declaration_id: int, kind: str):
    spec = decl.FILE_KINDS.get(kind)
    if spec is None:
        abort(404)
    attribute, mimetype = spec
    with db.get_conn() as conn:
        declaration = declarations_repository.get_declaration(conn, declaration_id)
    if declaration is None:
        abort(404)
    return send_stored_file(getattr(declaration, attribute), mimetype)


@bp.get("/declaraciones/<int:declaration_id>/cards/<int:card_id>/photo/<side>")
@permission_required("declarations.review")
def declaration_card_photo(declaration_id: int, card_id: int, side: str):
    """The front or back photo of one ownership card of the declaration, or
    the photo of its used plates."""
    attribute = decl.CARD_PHOTO_SIDES.get(side)
    if attribute is None:
        abort(404)
    with db.get_conn() as conn:
        cards = declarations_repository.list_declaration_cards(conn, declaration_id)
    card = next((c for c in cards if c.id == card_id), None)
    if card is None:
        abort(404)
    return send_stored_file(getattr(card, attribute), None)


@bp.get("/declaraciones/<int:declaration_id>/photos.zip")
@permission_required("declarations.review")
def declaration_photos_zip(declaration_id: int):
    """Every photo of the declaration (cédula and ownership cards) in one ZIP
    (decl.build_photos_zip); 404 when there is nothing to download."""
    with db.get_conn() as conn:
        declaration = declarations_repository.get_declaration(conn, declaration_id)
        cards = declarations_repository.list_declaration_cards(conn, declaration_id) if declaration else []
    if declaration is None:
        abort(404)
    archive = decl.build_photos_zip(declaration, cards)
    if archive is None:
        abort(404)
    response = send_file(
        io.BytesIO(archive), mimetype="application/zip", as_attachment=True,
        download_name=f"declaracion-{declaration_id}-fotos.zip",
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    return response


def _reassign_ids_from_form() -> frozenset[int]:
    """`declaration_cards.id` values ticked in the approve form
    (`reassign_<id>` checkboxes). The core refuses ids that do not belong to
    the declaration."""
    ids: set[int] = set()
    for field in request.form:
        match = _REASSIGN_FIELD.fullmatch(field)
        if match:
            ids.add(int(match.group(1)))
    return frozenset(ids)


def _decide(declaration_id: int, decision: str):
    """Shared approve/reject flow: unknown id -> list; ValueError -> detail
    with the message (400, nothing changed); success -> commit + redirect."""
    user_id = signed_in_user().user_id
    with db.get_conn() as conn:
        if declarations_repository.get_declaration(conn, declaration_id) is None:
            return redirect(url_for("declarations.declarations"))
    note = (request.form.get("note") or "").strip()
    reassign_ids = _reassign_ids_from_form() if decision == "approve" else frozenset()
    try:
        with db.get_conn() as conn:
            if decision == "approve":
                decl.approve_declaration(
                    conn, declaration_id, user_id, reassign_card_ids=reassign_ids, note=note or None,
                )
            else:
                decl.reject_declaration(conn, declaration_id, user_id, note)
            conn.commit()
    except ValueError as exc:
        return _render_detail(declaration_id, error=str(exc), reassign_ids=reassign_ids)
    current_app.logger.info(
        "declaration review: user=%s declaration_id=%s decision=%s",
        signed_in_user().username, declaration_id, decision,
    )
    return redirect(url_for("declarations.declaration_detail", declaration_id=declaration_id))


@bp.post("/declaraciones/<int:declaration_id>/approve")
@permission_required("declarations.review")
def declaration_approve(declaration_id: int):
    return _decide(declaration_id, "approve")


@bp.post("/declaraciones/<int:declaration_id>/reject")
@permission_required("declarations.review")
def declaration_reject(declaration_id: int):
    return _decide(declaration_id, "reject")


@bp.get("/declaraciones/<int:declaration_id>/pdf")
@permission_required("declarations.review")
def declaration_pdf(declaration_id: int):
    """The sworn declaration as a PDF to print and hand to the client. Any
    APPROVED declaration; it is mandatory (notarization) only with a PÉRDIDA
    card, for DETERIORO it is an optional extra."""
    with db.get_conn() as conn:
        declaration = declarations_repository.get_declaration(conn, declaration_id)
        cards = declarations_repository.list_declaration_cards(conn, declaration_id) if declaration else []
    if declaration is None:
        abort(404, "La declaración no existe.")
    if declaration.status != STATUS_APPROVED:
        abort(404, "El PDF solo está disponible para declaraciones aprobadas.")
    pdf = decl.build_pdf(declaration, cards, build_declaration_pdf)
    response = send_file(
        io.BytesIO(pdf), mimetype="application/pdf", as_attachment=True,
        download_name=f"declaracion-{declaration_id}.pdf",
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    return response


def _notarized_action(declaration_id: int, *, received: bool):
    """Shared mark/undo flow (decl.set_notarized). Unknown id -> list; an
    ineligible declaration -> detail with the message (400, nothing changed)."""
    error = None
    with db.get_conn() as conn:
        if declarations_repository.get_declaration(conn, declaration_id) is None:
            return redirect(url_for("declarations.declarations"))
        try:
            changed = decl.set_notarized(conn, declaration_id, signed_in_user().user_id, received=received)
        except ValueError as exc:
            error = str(exc)
        else:
            if changed:
                conn.commit()
                current_app.logger.info(
                    "declaration notarized: user=%s declaration_id=%s received=%s",
                    signed_in_user().username, declaration_id, received,
                )
    if error:
        return _render_detail(declaration_id, error=error)
    return redirect(url_for("declarations.declaration_detail", declaration_id=declaration_id))


@bp.post("/declaraciones/<int:declaration_id>/notarized")
@permission_required("declarations.review")
def declaration_notarized(declaration_id: int):
    return _notarized_action(declaration_id, received=True)


@bp.post("/declaraciones/<int:declaration_id>/notarized/undo")
@permission_required("declarations.review")
def declaration_notarized_undo(declaration_id: int):
    return _notarized_action(declaration_id, received=False)
