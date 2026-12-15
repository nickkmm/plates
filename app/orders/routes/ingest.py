"""/ingest and /ingest/pdf -- the "Registrar" form (order header + plate
lines, built by hand or pre-filled from an uploaded pedido PDF)."""

from __future__ import annotations

from flask import Blueprint, abort, current_app, render_template, request

from app.customers import repository as customers_repository
from app.declarations import repository as declarations_repository
from app.declarations.service import ACTING_AS_GESTOR
from app.orders import service
from app.orders.pdf_extract import ParsedPedido, PdfExtractError
from app.orders.pedido_upload import parse_uploaded_pedido
from app.orders.service import (
    DRAFT_CUSTOMER_FIELDS,
    DRAFT_HEADER_FIELDS,
    MAX_DECLARATION_ID,
    DeclarationUnusableError,
    DraftCustomer,
    DraftLine,
    DuplicatePlatesError,
    OrderDeliveredError,
    OrderDraft,
    OrderNumberExistsError,
    OrderValidationError,
    check_declaration,
    create_order,
    log_created_order,
)
from app.pricing import repository as pricing_repository
from app.shared import db
from app.shared.auth import permission_required, signed_in_user
from app.shared.normalize import (
    _CITY_SPECIFIC_TYPES,
    CUSTOMER_TYPES,
    DOCUMENT_RELATIONS,
    DOCUMENT_TYPES,
    PAYMENT_METHODS,
    REASONS,
    RECEIPT_TYPES,
    normalize_choice,
    normalize_city,
    normalize_plate_type,
    normalize_requested_by,
)
from app.web.helpers import FORM_PLATE_TYPES, _options, _padded, today_iso

bp = Blueprint("ingest", __name__)

# Order-level fields the "sticky" header dict carries (Fase 3): the original
# order_date/order_number/requested_by plus every POS field added on top.
# Single source of truth for this key set, used by _sticky_header_from_form
# (rebuilds it from a bounced POST) AND _form_from_pedido (builds it from a
# parsed PDF) -- these two used to drift independently (three separate
# hand-written dicts before this refactor: two inline in ingest_post, one in
# _form_from_pedido), which is exactly how a field silently stops
# round-tripping as more of them get added.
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


def _form_from_pedido(pedido: ParsedPedido) -> tuple[dict, list[dict], list[str]]:
    """Turn a parsed PDF into (header, lines, notices) for the /ingest form.

    Deliberately produces the exact same `header`/`lines` shapes the duplicate-
    warning path builds (see `_sticky_header_from_form`/`_sticky_lines_from_form`),
    so the review step is the real form, pre-filled — not a second UI that could
    drift from it. header uses the SAME key set as _sticky_header_from_form
    (_STICKY_HEADER_FIELDS). Fase 4 fills in every footer/extra-header field
    `pdf_extract` now parses (customer_document_number/tracking_number/
    client_order_number/delivery_date/payment_date/dispatched_by/
    customer_phone/received_by/payment_method/notes); the remaining keys
    (receipt_type/receipt_number/customer_type/customer_document_type/
    customer_document_relation/customer_email/customer_address/
    customer_neighborhood/customer_municipality) have
    no printed field anywhere on the document and stay blank, left for the
    person to fill by hand, same as an unrecognized plate_type already is.

    Anything the PDF left ambiguous is surfaced as a notice and left BLANK
    rather than guessed, so a wrong value can't ride along unnoticed.
    """
    notices: list[str] = []
    if not pedido.order_number:
        notices.append("No se pudo leer el N° de orden de producción — completalo antes de guardar.")
    if pedido.order_date is None:
        notices.append("No se pudo leer la fecha del pedido — completala antes de guardar.")
    elif pedido.order_date.isoformat() > today_iso():
        notices.append(
            f"La fecha del PDF ({pedido.order_date.isoformat()}) es futura — corregila antes de guardar."
        )
    if not pedido.requested_by:
        notices.append("No se pudo leer el cliente — completalo antes de guardar.")

    # normalize_choice never invents a value: blank OR an unrecognized value
    # both come back None here, and both cases get the same notice -- the
    # person always picks it from the dropdown themselves rather than trust
    # a guess.
    payment_method = normalize_choice(pedido.payment_method, PAYMENT_METHODS)
    if not payment_method:
        notices.append("El PDF no indica la forma de pago — elegila antes de guardar.")

    no_type = [str(i) for i, line in enumerate(pedido.lines, start=1) if not line.plate_type]
    if no_type:
        notices.append(
            f"El PDF no marca el tipo de placa en la(s) línea(s) {', '.join(no_type)} — "
            "elegilo antes de guardar."
        )

    # City is stored per plate, so a pedido listing several cities needs no
    # disambiguation: each line just carries its own, exactly as the PDF has it.
    header = dict.fromkeys(_STICKY_HEADER_FIELDS, "")
    header["order_date"] = pedido.order_date.isoformat() if pedido.order_date else ""
    header["order_number"] = pedido.order_number
    header["requested_by"] = pedido.requested_by
    header["customer_document_number"] = pedido.customer_document_number
    header["tracking_number"] = pedido.tracking_number
    header["client_order_number"] = pedido.client_order_number
    header["delivery_date"] = pedido.delivery_date.isoformat() if pedido.delivery_date else ""
    header["payment_date"] = pedido.payment_date.isoformat() if pedido.payment_date else ""
    header["dispatched_by"] = pedido.dispatched_by
    header["customer_phone"] = pedido.customer_phone
    header["received_by"] = pedido.received_by
    header["payment_method"] = payment_method or ""
    header["notes"] = pedido.notes
    lines = [
        {
            "line_type": line.line_type,
            "plate_type": line.plate_type,
            "plate_number": line.plate_number,
            "plate_to": line.plate_to,
            "quantity": line.quantity,
            "city": line.city or "",
            "reason": "",
            "vehicle_brand": "",
            "unit_price": "",
        }
        for line in pedido.lines
    ]
    return header, lines, notices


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


def _declaration_customer(conn, declaration: declarations_repository.DeclarationRecord,
                          cards: list[declarations_repository.DeclarationCardRecord]) -> customers_repository.CustomerRecord | None:
    """The declarant as a customer record: the gestor when a gestor filled the
    form in, otherwise the customer the cards were linked to on approval (the
    owner / possessor who declared)."""
    if declaration.acting_as == ACTING_AS_GESTOR:
        return customers_repository.get_customer(conn, declaration.gestor_id) if declaration.gestor_id else None
    for card in cards:
        if card.customer_id:
            return customers_repository.get_customer(conn, card.customer_id)
    return None


def _form_from_declaration(
    conn, declaration: declarations_repository.DeclarationRecord, cards: list[declarations_repository.DeclarationCardRecord],
    prices: dict[str, str],
) -> tuple[dict, list[dict], list[str]]:
    """Turn an approved declaration into (header, lines, notices) for the
    /ingest form -- the same shapes as _form_from_pedido, so the person reviews
    the real form pre-filled and nothing is saved by the GET.

    order_number and payment_method stay blank (staff decide them); the city of
    each line is the card's "matriculado en" (blank when the card has none, and
    staff fill it in); unit_price is the current tariff for the card's type
    when there is one.
    """
    notices = ["Completá el N° de orden y elegí la forma de pago."]
    header = dict.fromkeys(_STICKY_HEADER_FIELDS, "")
    header["order_date"] = today_iso()

    customer = _declaration_customer(conn, declaration, cards)
    if customer is not None:
        header["requested_by"] = customer.name
        header["customer_type"] = customer.type or ""
        header["customer_document_type"] = customer.document_type or ""
        header["customer_document_number"] = customer.document_number or ""
        header["customer_document_relation"] = customer.document_relation or ""
        header["customer_phone"] = customer.phone or ""
        header["customer_email"] = customer.email or ""
        header["customer_address"] = customer.address or ""
        header["customer_neighborhood"] = customer.neighborhood or ""
        header["customer_municipality"] = customer.municipality or ""
    else:
        declarant = declaration.submitted_data.get("declarant") or {}
        header["requested_by"] = normalize_requested_by(str(declarant.get("name") or ""))
        notices.append(
            "No se encontró el cliente de esta declaración entre los clientes guardados: "
            "revisá el nombre y completá sus datos."
        )

    lines: list[dict] = []
    unknown_type: list[str] = []
    city_specific: list[str] = []
    for number, card in enumerate(cards, start=1):
        plate_type = normalize_plate_type(card.vehicle_type) or ""
        city = normalize_city(card.registered_in) or ""
        if plate_type not in FORM_PLATE_TYPES:
            plate_type = ""
            unknown_type.append(str(number))
        elif plate_type in _CITY_SPECIFIC_TYPES and not city:
            city_specific.append(str(number))
        lines.append({
            "line_type": "placa", "plate_type": plate_type,
            "plate_number": card.plate_number, "plate_to": "",
            "quantity": card.plate_quantity, "city": city,
            "reason": card.reason, "vehicle_brand": card.vehicle_brand or "",
            "unit_price": prices.get(plate_type, ""),
        })
    if unknown_type:
        notices.append(
            f"La tarjeta de propiedad de la(s) línea(s) {', '.join(unknown_type)} no tiene un tipo "
            "de placa reconocido — elegilo antes de guardar."
        )
    if city_specific:
        notices.append(
            f"Completá la ciudad de la(s) línea(s) {', '.join(city_specific)}: las placas de "
            "CARRO PARTICULAR y CARRO PÚBLICO son específicas de una ciudad."
        )
    return header, lines, notices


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
        check = check_declaration(conn, declaration_id)
        if check.declaration is None:
            abort(404)
        if check.error:
            return render_template(
                "ingest.html", **context, error=check.error, attended_order=check.attended_order,
            )
        header, lines, notices = _form_from_declaration(
            conn, check.declaration, check.cards, context["prices"],
        )
    return render_template(
        "ingest.html", **context, header=header, lines=lines, notices=notices,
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
        pedido = parse_uploaded_pedido(upload.read())
    except PdfExtractError as e:
        return render_template("ingest_pdf.html", error=str(e)), 400
    except Exception:  # never 500 on a bad upload — always offer manual entry
        current_app.logger.exception("Unexpected failure parsing uploaded pedido")
        return render_template(
            "ingest_pdf.html",
            error="No se pudo procesar el archivo. Ingresá la orden manualmente.",
        ), 400

    header, lines, notices = _form_from_pedido(pedido)
    with db.get_conn() as conn:
        # Read-only: surface "esta orden ya existe" as soon as the file is
        # previewed, not only after a first failed POST /ingest save attempt.
        # This route never writes to the DB either way.
        order_duplicates = (
            service.orders_with_number(conn, pedido.order_number) if pedido.order_number else []
        )
        context = _form_context(conn)
    return render_template(
        "ingest.html", **context,
        header=header, lines=lines, notices=notices, order_duplicates=order_duplicates,
    )
