"""/records/* -- browse/search existing orders, view and edit one order's
full detail, and a PDF-based consult-only duplicate check."""

from __future__ import annotations

from flask import Blueprint, current_app, redirect, render_template, request, url_for

from app.orders import repository as orders_repository
from app.orders import service
from app.orders.pdf_extract import PdfExtractError
from app.orders.pedido_upload import parse_uploaded_pedido
from app.pricing import repository as pricing_repository
from app.production import repository as production_repository
from app.shared import db
from app.shared.auth import permission_required, signed_in_user
from app.shared.normalize import (
    PAYMENT_METHODS,
    REASONS,
    RECEIPT_TYPES,
    clean_plate,
    is_real_plate,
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


@bp.get("/records")
@permission_required("records.view")
def records():
    query = (request.args.get("q") or "").strip()
    with db.get_conn() as conn:
        if query:
            results = orders_repository.search_plates_by_number(conn, query)
            order_matches = orders_repository.search_orders_by_number(conn, query)
            rows = None
        else:
            results = None
            order_matches = None
            rows = orders_repository.recent_orders(conn)
    return render_template("records.html", rows=rows, query=query, results=results,
                           order_matches=order_matches, pdf_results=None)


def _order_voided(plates: list[dict]) -> bool:
    """Whether the ORDER is voided -- stored per-plate in the schema, but
    meant as one whole-order fact (an 'anulada_orden' line always applies to
    every plate at once), so the UI shows/edits it once at the header."""
    return any(p["is_voided"] for p in plates)


@bp.get("/records/<int:order_id>")
@permission_required("records.view")
def record_detail(order_id):
    # ?q= only ever arrives here as a passthrough from a Registros search
    # result's own "Ver" link (see records.html/_orders_table.html), so
    # "Volver a Registros" can send the person back to their actual search
    # instead of always landing on the unfiltered recent-orders list.
    back_query = (request.args.get("q") or "").strip()
    with db.get_conn() as conn:
        order, plates = orders_repository.order_detail(conn, order_id)
        requesters, cities = _options(conn)
        prices = {pt: str(price) for pt, price in pricing_repository.current_prices(conn).items()}
        production_status = production_repository.get_production_status(conn, order_id)
    if not order:
        return redirect(url_for("records.records"))
    return render_template("record_detail.html", order=order, plates=plates,
                           cities=cities, requesters=requesters, categories=FORM_PLATE_TYPES,
                           receipt_types=RECEIPT_TYPES, payment_methods=PAYMENT_METHODS,
                           reasons=REASONS, prices=prices,
                           today=today_iso(), order_voided=_order_voided(plates),
                           production_status=production_status, back_query=back_query)


def _record_detail_error(order_id: int, error: str):
    """Re-render the Registro detail page with a validation error, instead of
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
        return redirect(url_for("records.records"))
    except Exception as e:
        return _record_detail_error(order_id, f"Error: {e}")
    service.log_updated_order(current_app.logger, signed_in_user().username, updated)
    return redirect(url_for("records.record_detail", order_id=order_id))


@bp.post("/records/search-pdf")
@permission_required("records.view")
def records_search_pdf():
    """Upload a pedido (PDF or Excel .xlsx) to check its plates against the DB. Consult only:
    this NEVER inserts/updates/deletes anything, unlike /ingest/pdf which leads
    toward saving. Works even if the PDF's header (order number/date/client) is
    unreadable -- unlike /ingest/pdf's flow, only the plate lines matter here."""
    upload = request.files.get("file") or request.files.get("pdf")  # "pdf": pages opened before the rename
    if upload is None or not upload.filename:
        return render_template("records.html", rows=None, query=None,
                               pdf_error="Elegí un archivo (PDF o Excel) para buscar."), 400

    try:
        pedido = parse_uploaded_pedido(upload.read())
    except PdfExtractError as e:
        return render_template("records.html", rows=None, query=None, pdf_error=str(e)), 400
    except Exception:
        current_app.logger.exception("Unexpected failure parsing uploaded pedido for search")
        return render_template("records.html", rows=None, query=None,
                               pdf_error="No se pudo procesar el archivo."), 400

    candidates: list[str] = []
    seen: set[str] = set()
    for line in pedido.lines:
        for raw in (line.plate_number, line.plate_to):
            if raw and is_real_plate(raw):
                cleaned = clean_plate(raw)
                if cleaned not in seen:
                    seen.add(cleaned)
                    candidates.append(cleaned)

    with db.get_conn() as conn:
        pdf_results = [
            {"plate_number": pn, "matches": orders_repository.find_orders_for_plate(conn, pn)}
            for pn in candidates
        ]
    return render_template("records.html", rows=None, query=None,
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
    return redirect(url_for("records.records"))
