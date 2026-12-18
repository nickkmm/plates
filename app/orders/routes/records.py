"""/records/* -- the Flask bridge the Next.js /orders screen links to until
its own task replaces it: a PDF-based consult-only duplicate check. The order
edit and delete are the /orders panel, on PUT and DELETE /api/orders/<id>."""

from __future__ import annotations

from flask import Blueprint, current_app, render_template, request

from app.orders.drafts import lookup_plates
from app.orders.pdf_extract import PdfExtractError
from app.orders.pedido_upload import read_uploaded_pedido
from app.shared import db
from app.shared.auth import permission_required

bp = Blueprint("records", __name__)


@bp.get("/records/search-pdf")
@permission_required("records.view")
def records_search_pdf_page():
    """The empty upload form; the header of /orders links here."""
    return render_template("records_search_pdf.html", pdf_results=None)


@bp.post("/records/search-pdf")
@permission_required("records.view")
def records_search_pdf():
    """Upload a pedido (PDF or Excel .xlsx) to check its plates against the DB. Consult only:
    this NEVER inserts/updates/deletes anything, unlike POST /api/order-drafts,
    which leads toward saving. Works even if the PDF's header (order number/date/client) is
    unreadable: only the plate lines matter here."""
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
