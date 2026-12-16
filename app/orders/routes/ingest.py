"""/ingest and /ingest/pdf -- the "Registrar" form (order header + plate
lines, built by hand or pre-filled from an uploaded pedido PDF)."""

from __future__ import annotations

from flask import Blueprint, abort, current_app, render_template, request

from app.customers import repository as customers_repository
from app.orders.drafts import PrefilledOrder, draft_from_declaration, draft_from_pedido
from app.orders.pdf_extract import PdfExtractError
from app.orders.pedido_upload import read_uploaded_pedido
from app.orders.service import (
    DRAFT_CUSTOMER_FIELDS,
    DRAFT_HEADER_FIELDS,
    MAX_DECLARATION_ID,
    DeclarationNotFoundError,
    DeclarationUnusableError,
    DraftCustomer,
    DraftLine,
    DuplicatePlatesError,
    OrderDeliveredError,
    OrderDraft,
    OrderNumberExistsError,
    OrderValidationError,
    create_order,
    log_created_order,
)
from app.pricing import repository as pricing_repository
from app.shared import db
from app.shared.auth import permission_required, signed_in_user
from app.shared.normalize import (
    CUSTOMER_TYPES,
    DOCUMENT_RELATIONS,
    DOCUMENT_TYPES,
    PAYMENT_METHODS,
    REASONS,
    RECEIPT_TYPES,
)
from app.web.helpers import FORM_PLATE_TYPES, _options, _padded, today_iso

bp = Blueprint("ingest", __name__)

# Order-level fields the "sticky" header dict carries (Fase 3): the original
# order_date/order_number/requested_by plus every POS field added on top.
# Single source of truth for this key set, used by _sticky_header_from_form
# (rebuilds it from a bounced POST) AND _form_from_draft (builds it from a
# pedido's or a declaration's draft) -- these used to drift independently
# (three separate hand-written dicts), which is exactly how a field silently
# stops round-tripping as more of them get added.
_STICKY_HEADER_FIELDS: tuple[str, ...] = (
    "order_date", "order_number", "requested_by",
    "receipt_type", "receipt_number",
    "customer_type", "customer_document_type", "customer_document_number",
    "customer_document_relation", "customer_phone", "customer_email",
    "customer_address", "customer_neighborhood", "customer_municipality",
    "payment_method", "tracking_number", "client_order_number",
    "delivery_date", "payment_date", "dispatched_by", "received_by", "notes",
)


def _sticky_header_from_form(form) -> dict:
    """Re-derive the order-header fields (order + cliente fieldsets) exactly
    as typed, to redisplay the form without losing work when a duplicate-
    order/duplicate-plate notice interrupts the save. The one place this
    dict is built -- see _STICKY_HEADER_FIELDS' docstring."""
    return {field: form.get(field, "") for field in _STICKY_HEADER_FIELDS}


def _draft_from_form(form) -> OrderDraft:
    """The order as typed in the form, for service.create_order. The per-line
    fields beyond quantity are _padded(...)-wrapped: they're optional inputs,
    so a shorter list would otherwise truncate the zip and silently drop plate
    lines. Lines with a blank plate_type are kept here (create_order skips
    them), so a line's index matches its position in the form."""
    plate_types = form.getlist("plate_type")
    n = len(plate_types)
    return OrderDraft(
        **{name: form.get(name) for name in DRAFT_HEADER_FIELDS},
        customer=DraftCustomer(**{name: form.get(f"customer_{name}") for name in DRAFT_CUSTOMER_FIELDS}),
        lines=[
            DraftLine(
                line_type=lt, plate_type=pt, plate_number=pn, plate_to=pto, quantity=qty, city=ct,
                reason=rs, vehicle_brand=vb, unit_price=up,
            )
            for lt, pt, pn, pto, qty, ct, rs, vb, up in zip(
                form.getlist("line_type"), plate_types,
                form.getlist("plate_number"), form.getlist("plate_to"), form.getlist("quantity"),
                _padded(form.getlist("city"), n),
                _padded(form.getlist("reason"), n),
                _padded(form.getlist("vehicle_brand"), n),
                _padded(form.getlist("unit_price"), n),
                strict=False,
            )
        ],
    )


def _sticky_lines_from_form(form) -> list[dict]:
    """Re-derive the plate-line table as-typed, to redisplay the form without
    losing work when a duplicate warning interrupts the save. reason/
    vehicle_brand/unit_price (Fase 2) are _padded(...)-wrapped exactly like
    city already is -- they're optional per-line inputs, so a shorter list
    would otherwise truncate the zip and silently drop plate lines."""
    plate_types = form.getlist("plate_type")
    n = len(plate_types)
    return [
        {"line_type": lt, "plate_type": pt, "plate_number": pn, "plate_to": pto,
         "quantity": qty, "city": ct, "reason": rs, "vehicle_brand": vb, "unit_price": up}
        for lt, pt, pn, pto, qty, ct, rs, vb, up in zip(
            form.getlist("line_type"), plate_types,
            form.getlist("plate_number"), form.getlist("plate_to"), form.getlist("quantity"),
            _padded(form.getlist("city"), n),
            _padded(form.getlist("reason"), n),
            _padded(form.getlist("vehicle_brand"), n),
            _padded(form.getlist("unit_price"), n),
            strict=False,
        )
        if (pt or "").strip()
    ]


def _form_from_draft(draft: PrefilledOrder) -> tuple[dict, list[dict]]:
    """A draft (app/orders/drafts.py) as the (header, lines) of the /ingest
    form: the same shapes the duplicate-warning path builds (see
    _sticky_header_from_form/_sticky_lines_from_form), so the review step is
    the real form, pre-filled -- not a second UI that could drift from it.
    What the draft doesn't know is blank."""
    values = {
        **vars(draft.header),
        **{f"customer_{name}": value for name, value in vars(draft.customer).items()},
    }
    header = {name: values[name] or "" for name in _STICKY_HEADER_FIELDS}
    lines = [
        {name: "" if value is None else value for name, value in vars(line).items()}
        | {"unit_price": "" if line.unit_price is None else str(line.unit_price)}
        for line in draft.lines
    ]
    return header, lines


def _pricing_context(conn) -> dict[str, str]:
    """{plate_type: unit_price} as JSON-safe strings (Decimal isn't directly
    serializable) -- embedded in ingest.html so its JS can pre-fill a line's
    "Valor" input with the current suggested tariff the moment a plate_type
    is chosen, without a round trip. A type with no configured tariff yet is
    simply absent (never a fabricated 0), same contract as
    pricing_repository.current_prices itself."""
    return {plate_type: str(price) for plate_type, price in pricing_repository.current_prices(conn).items()}


def _customers_context(conn) -> dict[str, dict]:
    """{customer.name: {attributes...}} embedded in ingest.html so its JS can
    auto-fill the 'cliente' fieldset the instant the typed/selected name
    matches an existing customer -- same "embed the whole small lookup list"
    pattern already used for distinct_requested_by/distinct_cities (this app
    has no JSON/AJAX endpoints anywhere else, so a lookup endpoint would be
    the odd one out). Matching against this dict is a client-side
    convenience only -- resolve_or_create_customer (server-side, via
    normalize_requested_by) is what actually decides which customer an order
    resolves to, so a miss here is harmless."""
    return {
        c.name: {
            "type": c.type or "", "document_type": c.document_type or "",
            "document_number": c.document_number or "", "document_relation": c.document_relation or "",
            "phone": c.phone or "", "email": c.email or "",
            "address": c.address or "", "neighborhood": c.neighborhood or "",
            "municipality": c.municipality or "",
        }
        for c in customers_repository.list_customers(conn)
    }


def _form_context(conn) -> dict:
    """The template variables every render of ingest.html needs (dropdown and
    autofill data) -- the same block used to be repeated at each render site."""
    requesters, cities = _options(conn)
    return {
        "requesters": requesters, "cities": cities,
        "categories": FORM_PLATE_TYPES, "today": today_iso(),
        "receipt_types": RECEIPT_TYPES, "customer_types": CUSTOMER_TYPES,
        "document_types": DOCUMENT_TYPES, "document_relations": DOCUMENT_RELATIONS,
        "payment_methods": PAYMENT_METHODS, "reasons": REASONS,
        "prices": _pricing_context(conn), "customers": _customers_context(conn),
    }


def _parse_declaration_id(raw: str | None) -> int | None:
    """The declaration id from the query string / hidden input, or None when
    it is not a positive integer that can be a real id."""
    try:
        value = int((raw or "").strip())
    except ValueError:
        return None
    return value if 0 < value <= MAX_DECLARATION_ID else None


@bp.get("/ingest")
@permission_required("orders.capture")
def ingest():
    """The blank form, or -- with `?declaration_id=N` -- the form pre-filled
    from an approved, not yet attended declaration (nothing is saved here)."""
    raw_declaration_id = request.args.get("declaration_id")
    declaration_id = _parse_declaration_id(raw_declaration_id)
    if raw_declaration_id is not None and declaration_id is None:
        abort(404)
    with db.get_conn() as conn:
        context = _form_context(conn)
        if declaration_id is None:
            return render_template("ingest.html", **context)
        try:
            draft = draft_from_declaration(conn, declaration_id)
        except DeclarationNotFoundError:
            abort(404)
        except DeclarationUnusableError as e:
            return render_template(
                "ingest.html", **context, error=e.message, attended_order=e.attended_order,
            )
    header, lines = _form_from_draft(draft)
    return render_template(
        "ingest.html", **context, header=header, lines=lines, notices=draft.notices,
        notices_title=(
            f"Revisá esto antes de guardar — los datos vienen de la declaración "
            f"#{declaration_id}, todavía no se guardó nada."
        ),
        declaration_id=declaration_id,
    )


@bp.post("/ingest")
@permission_required("orders.capture")
def ingest_post():
    """Save the typed order through service.create_order and render the form
    again: the summary on success, otherwise the refusal with the form as
    typed (and the hidden declaration_id while the declaration is still
    usable)."""
    summary = None
    error = None
    duplicates = None
    order_duplicates = None
    attended_order = None
    attended_declaration_id: int | None = None
    field_errors: dict[str, str] = {}
    keep_form = True
    raw_declaration_id = (request.form.get("declaration_id") or "").strip()
    # A malformed hidden id is passed on as 0, which create_order refuses as
    # an unknown declaration.
    declaration_id = (_parse_declaration_id(raw_declaration_id) or 0) if raw_declaration_id else None
    user = signed_in_user()
    try:
        with db.get_conn() as conn:
            created = create_order(
                conn, _draft_from_form(request.form), created_by=user.user_id, declaration_id=declaration_id,
                confirm_order_duplicate=bool(request.form.get("confirm_order_duplicate")),
                confirm_duplicate=bool(request.form.get("confirm_duplicate")),
                replace=bool(request.form.get("replace_order")),
            )
        log_created_order(current_app.logger, user.username, created)
        summary = created.summary
        attended_declaration_id = declaration_id
        keep_form = False
    except DeclarationUnusableError as e:
        error = e.message
        attended_order = e.attended_order
        declaration_id = None  # refused: the hidden field is not carried on
    except OrderValidationError as e:
        error = e.message
        # The template names the customer fields as the form does.
        field_errors = {name.replace("customer.", "customer_", 1): msg for name, msg in e.fields.items()}
    except OrderNumberExistsError as e:
        order_duplicates = e.orders
    except DuplicatePlatesError as e:
        duplicates = e.plates
    except OrderDeliveredError as e:
        # *Reemplazar* was refused before deleting anything; the transaction
        # rolled back (no customer, no declaration attended).
        error = str(e)
    except Exception as e:  # surface DB/unexpected errors without crashing
        error = f"Error: {e}"  # the transaction rolled back, nothing was saved
        # A declaration-backed order is worth not retyping: keep the form.
        keep_form = declaration_id is not None

    with db.get_conn() as conn:
        context = _form_context(conn)
    return render_template(
        "ingest.html", **context,
        summary=summary.model_dump() if summary else None, error=error,
        duplicates=duplicates, order_duplicates=order_duplicates,
        header=_sticky_header_from_form(request.form) if keep_form else None,
        lines=_sticky_lines_from_form(request.form) if keep_form else None,
        # After a successful save the form is blank again, so the hidden field
        # is only carried while the declaration still has to be attended.
        declaration_id=None if attended_declaration_id else declaration_id,
        attended_declaration_id=attended_declaration_id, attended_order=attended_order,
        field_errors=field_errors,
    )


@bp.route("/ingest/pdf", methods=["GET", "POST"])
@permission_required("orders.capture")
def ingest_pdf():
    """Upload a pedido, PDF or Excel (.xlsx) (GET), and review the parse in the normal form (POST).

    POST intentionally does NOT save: it renders `ingest.html` pre-filled, so
    the person reviews/corrects and then submits to POST /ingest exactly like a
    hand-typed order — including the duplicate-plate warning gate, for free.
    """
    if request.method == "GET":
        return render_template("ingest_pdf.html")

    upload = request.files.get("file") or request.files.get("pdf")  # "pdf": pages opened before the rename
    if upload is None or not upload.filename:
        return render_template("ingest_pdf.html", error="Elegí un archivo (PDF o Excel) para subir."), 400

    try:
        pedido = read_uploaded_pedido(upload.read(), current_app.logger)
    except PdfExtractError as e:
        return render_template("ingest_pdf.html", error=str(e)), 400

    with db.get_conn() as conn:
        # Read-only: the draft's existing_orders surface "esta orden ya
        # existe" as soon as the file is previewed, not only after a first
        # failed POST /ingest save attempt.
        draft = draft_from_pedido(conn, pedido)
        context = _form_context(conn)
    header, lines = _form_from_draft(draft)
    return render_template(
        "ingest.html", **context,
        header=header, lines=lines, notices=draft.notices, order_duplicates=draft.existing_orders,
    )
