"""/records/* -- the Flask bridges the Next.js /orders screen links to until
their own tasks replace them: the edit page of one order (with its save and
delete), and a PDF-based consult-only duplicate check."""

from __future__ import annotations

from flask import Blueprint, current_app, redirect, render_template, request

from app.orders import repository as orders_repository
from app.orders import service
from app.orders.drafts import lookup_plates
from app.orders.pdf_extract import PdfExtractError
from app.orders.pedido_upload import read_uploaded_pedido
from app.pricing import repository as pricing_repository
from app.production import repository as production_repository
from app.shared import db
from app.shared.auth import permission_required, signed_in_user
from app.shared.normalize import (
    PAYMENT_METHODS,
    REASONS,
    RECEIPT_TYPES,
)
from app.web.helpers import FORM_PLATE_TYPES, _options, _padded, today_iso

bp = Blueprint("records", __name__)


def _edit_from_form(form) -> service.OrderEdit:
    """The Registro edit form as typed, for service.update_order. A row with
    no plate_id is a newly-added plate, otherwise it edits that plate; a row
    removed client-side before saving is simply absent.

    order_voided is a single header-level checkbox: the whole order is
    voided, not one plate. The optional per-line fields are
    _padded(...)-wrapped, since a list shorter than plate_type would
    otherwise silently truncate the zip and drop rows.
    """
    plate_types = form.getlist("plate_type")
    n = len(plate_types)
    return service.OrderEdit(
        **{name: form.get(name) for name in service.DRAFT_HEADER_FIELDS},
        is_voided=form.get("order_voided") == "on",
        lines=[
            service.OrderEditLine(
                id=int(pid) if pid else None, plate_type=pt, plate_number=pn, plate_to=pto, city=ct,
                quantity=qty, is_plate_annulled=annulled == "on", reason=rs, vehicle_brand=vb, unit_price=up,
            )
            for pid, pt, pn, pto, ct, qty, annulled, rs, vb, up in zip(
                _padded(form.getlist("plate_id"), n), plate_types,
                form.getlist("plate_number"), form.getlist("plate_to"),
                _padded(form.getlist("city"), n), form.getlist("quantity"),
                form.getlist("is_plate_annulled"),
                _padded(form.getlist("reason"), n),
                _padded(form.getlist("vehicle_brand"), n),
                _padded(form.getlist("unit_price"), n),
                strict=False,
            )
        ],
    )


def _order_voided(plates: list[dict]) -> bool:
    """Whether the ORDER is voided -- stored per-plate in the schema, but
    meant as one whole-order fact (an 'anulada_orden' line always applies to
    every plate at once), so the UI shows/edits it once at the header."""
    return any(p["is_voided"] for p in plates)


def _orders_panel_url(order_id: int) -> str:
    """The order's read-only panel on the Next.js /orders screen."""
    return f"/orders?order={order_id}"


@bp.get("/records/<int:order_id>/edit")
@permission_required("records.view")
def record_edit(order_id):
    with db.get_conn() as conn:
        order, plates = orders_repository.order_detail(conn, order_id)
        requesters, cities = _options(conn)
        prices = {pt: str(price) for pt, price in pricing_repository.current_prices(conn).items()}
        production_status = production_repository.get_production_status(conn, order_id)
    if not order:
        return redirect("/orders")
    return render_template("record_detail.html", order=order, plates=plates,
                           cities=cities, requesters=requesters, categories=FORM_PLATE_TYPES,
                           receipt_types=RECEIPT_TYPES, payment_methods=PAYMENT_METHODS,
                           reasons=REASONS, prices=prices,
                           today=today_iso(), order_voided=_order_voided(plates),
                           production_status=production_status)


def _record_detail_error(order_id: int, error: str):
    """Re-render the order's edit page with a validation error, instead of
    losing the person's edits on a bad plate number. Shared by record_save."""
    with db.get_conn() as conn:
        order, plates = orders_repository.order_detail(conn, order_id)
        requesters, cities = _options(conn)
        prices = {pt: str(price) for pt, price in pricing_repository.current_prices(conn).items()}
        production_status = production_repository.get_production_status(conn, order_id)
    return render_template("record_detail.html", order=order, plates=plates,
                           cities=cities, requesters=requesters, categories=FORM_PLATE_TYPES,
                           receipt_types=RECEIPT_TYPES, payment_methods=PAYMENT_METHODS,
                           reasons=REASONS, prices=prices,
                           today=today_iso(), order_voided=_order_voided(plates),
                           production_status=production_status, error=error), 400


@bp.post("/records/<int:order_id>/save")
@permission_required("orders.capture")
def record_save(order_id):
    """Save every change made on the Registro detail page in one shot: the
    order header (date/number/solicitado por/anulada/POS fields), edits to
    existing plates, any new plate rows added, and the removal of any row the
    person deleted client-side -- one form, one button, same shape as
    /ingest's "Guardar orden" rather than a separate save per row.

    The rules are service.update_order's, shared with PUT /api/orders/<id>.
    """
    try:
        with db.get_conn() as conn:
            updated = service.update_order(conn, order_id, _edit_from_form(request.form))
            conn.commit()
    except service.OrderNotFoundError:
        return redirect("/orders")
    except Exception as e:
        return _record_detail_error(order_id, f"Error: {e}")
    service.log_updated_order(current_app.logger, signed_in_user().username, updated)
    return redirect(_orders_panel_url(order_id))


@bp.get("/records/search-pdf")
@permission_required("records.view")
def records_search_pdf_page():
    """The empty upload form; the header of /orders links here."""
    return render_template("records_search_pdf.html", pdf_results=None)


@bp.post("/records/search-pdf")
@permission_required("records.view")
def records_search_pdf():
    """Upload a pedido (PDF or Excel .xlsx) to check its plates against the DB. Consult only:
    this NEVER inserts/updates/deletes anything, unlike /ingest/pdf which leads
    toward saving. Works even if the PDF's header (order number/date/client) is
    unreadable -- unlike /ingest/pdf's flow, only the plate lines matter here."""
    upload = request.files.get("file") or request.files.get("pdf")  # "pdf": pages opened before the rename
    if upload is None or not upload.filename:
        return render_template("records_search_pdf.html", pdf_results=None,
                               pdf_error="Elegí un archivo (PDF o Excel) para buscar."), 400

    try:
        pedido = read_uploaded_pedido(upload.read(), current_app.logger)
    except PdfExtractError as e:
        return render_template("records_search_pdf.html", pdf_results=None, pdf_error=str(e)), 400

    with db.get_conn() as conn:
        pdf_results = lookup_plates(conn, pedido)
    return render_template("records_search_pdf.html",
                           pdf_results=pdf_results, pdf_filename=upload.filename)


@bp.post("/records/delete")
@permission_required("records.delete")
def records_delete():
    order_id = int(request.form["order_id"])
    try:
        with db.get_conn() as conn:
            service.delete_order(conn, order_id)
            conn.commit()
    except service.OrderNotFoundError:
        pass  # already deleted: the list no longer shows it
    except service.OrderDeliveredError as e:
        return _record_detail_error(order_id, str(e))
    return redirect("/orders")
