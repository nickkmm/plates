"""Customer pedido rules: the state rules (pure), the open pedido and the
sent and returned pedidos of the portal API (app/portal/api.py).

A pedido moves open -> submitted -> attended, or submitted -> returned ->
submitted when INGSE sends it back to fix. "attended" is never stored: it is
a submitted pedido with a production order linked (like the declarations), so
deleting that order makes the pedido submitted again.

app/portal/repository.py enforces the same transitions in SQL, with one
conditional UPDATE each.

The open pedido functions take the caller's `customer_id` and `user_id`
(from the access token) and act only on that user's open pedido; nothing here
commits, the caller does (see app/shared/db.py). Field errors raise
PedidoValidationError, its `fields` keyed like the request body.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import datetime, timedelta

import psycopg
from psycopg.rows import DictRow

from app.orders.pdf_extract import ParsedLine, PdfExtractError
from app.orders.pedido_upload import read_uploaded_pedido
from app.orders.service import OrderProgress, order_progress
from app.portal import repository
from app.portal.plate_ranges import PlateRangeError, count_range
from app.portal.repository import (
    STATUS_OPEN,
    STATUS_RETURNED,
    STATUS_SUBMITTED,
    CustomerPedidoLineRecord,
    CustomerPedidoRecord,
    PlateMatchRecord,
)
from app.shared.cities import MSG_CITY_UNKNOWN, find_city
from app.shared.normalize import (
    PAYMENT_METHODS,
    PLATE_TYPES,
    clean_plate,
    max_plates_per_card,
    normalize_choice,
    validate_plate,
)

# The derived state of a submitted pedido with its production order.
STATE_ATTENDED = "attended"
PEDIDO_STATES = (STATUS_OPEN, STATUS_SUBMITTED, STATUS_RETURNED, STATE_ATTENDED)

ALLOWED_TRANSITIONS = frozenset({
    (STATUS_OPEN, STATUS_SUBMITTED),
    (STATUS_SUBMITTED, STATUS_RETURNED),
    (STATUS_RETURNED, STATUS_SUBMITTED),
    (STATUS_SUBMITTED, STATE_ATTENDED),
})

MSG_INVALID_TRANSITION = "El pedido no admite este cambio en su estado actual. Revisa el estado e inténtalo de nuevo."


class InvalidTransitionError(ValueError):
    """The pedido can't move between those states; the message is the Spanish
    one for the user."""


def pedido_state(status: str, production_order_id: int | None) -> str:
    """The pedido's state (one of PEDIDO_STATES) from its stored columns.
    attended_at is not used: it keeps its value after the order is deleted."""
    if status == STATUS_SUBMITTED and production_order_id is not None:
        return STATE_ATTENDED
    return status


def check_transition(from_state: str, to_state: str) -> None:
    """Raise InvalidTransitionError unless a pedido may move from
    `from_state` to `to_state`."""
    if (from_state, to_state) not in ALLOWED_TRANSITIONS:
        raise InvalidTransitionError(MSG_INVALID_TRANSITION)


# The state the customer sees of a sent pedido: its stored state plus, once
# attended, the production status of its order (read through app/orders).
CUSTOMER_PENDING_REVIEW = "pending_review"
CUSTOMER_RETURNED = "returned"
CUSTOMER_RECEIVED = "received"
CUSTOMER_IN_PRODUCTION = "in_production"
CUSTOMER_READY = "ready"
CUSTOMER_DELIVERED = "delivered"
CUSTOMER_STATES = (
    CUSTOMER_PENDING_REVIEW, CUSTOMER_RETURNED, CUSTOMER_RECEIVED, CUSTOMER_IN_PRODUCTION, CUSTOMER_READY,
    CUSTOMER_DELIVERED,
)
# An order's production status -> the customer's state.
_PRODUCTION_CUSTOMER_STATES = {
    "pending": CUSTOMER_RECEIVED, "in_progress": CUSTOMER_IN_PRODUCTION, "ready": CUSTOMER_READY,
    "delivered": CUSTOMER_DELIVERED,
}
CUSTOMER_STATE_LABELS = {
    CUSTOMER_PENDING_REVIEW: "Por revisar",
    CUSTOMER_RETURNED: "Devuelto para corregir",
    CUSTOMER_RECEIVED: "Recibido · pedido {order_number}",
    CUSTOMER_IN_PRODUCTION: "En producción",
    CUSTOMER_READY: "Listo",
    CUSTOMER_DELIVERED: "Entregado",
}


@dataclass
class CustomerState:
    """The state a customer sees. `order_number` is set once an order is
    linked; `received_by_name` and `delivered_at` only when it was delivered
    with a signed delivery."""

    code: str
    label: str
    order_number: str | None = None
    received_by_name: str | None = None
    delivered_at: datetime | None = None


def customer_state(status: str, production_order_id: int | None, progress: OrderProgress | None) -> CustomerState:
    """The customer's state of a sent pedido from its stored columns and the
    OrderProgress of its order (None when it has none)."""
    state = pedido_state(status, production_order_id)
    if state == STATUS_RETURNED:
        return CustomerState(code=CUSTOMER_RETURNED, label=CUSTOMER_STATE_LABELS[CUSTOMER_RETURNED])
    if state != STATE_ATTENDED or progress is None:
        return CustomerState(code=CUSTOMER_PENDING_REVIEW, label=CUSTOMER_STATE_LABELS[CUSTOMER_PENDING_REVIEW])
    code = _PRODUCTION_CUSTOMER_STATES[progress.production_status]
    return CustomerState(
        code=code, label=CUSTOMER_STATE_LABELS[code].format(order_number=progress.order_number),
        order_number=progress.order_number, received_by_name=progress.received_by_name,
        delivered_at=progress.delivered_at,
    )


# --- The open pedido -------------------------------------------------------

LINE_TYPES = ("placa", "rango")
QUANTITY_MIN, QUANTITY_MAX = 1, 999
# Lines a user may add per window, counted from the lines still stored.
LINE_LIMIT = 300
LINE_WINDOW = timedelta(hours=1)
MAX_IMPORT_BYTES = 5 * 1024 * 1024
_ZIP_MAGIC = b"PK\x03\x04"           # .xlsx
_OLE_MAGIC = b"\xd0\xcf\x11\xe0"     # legacy .xls (read_uploaded_pedido gives its hint)

MSG_LINE_TYPE = "Elige si la línea es una placa o un rango."
MSG_PLATE_TYPE = "Elige un tipo de placa de la lista."
MSG_PLATE_REQUIRED = "Escribe la placa."
MSG_RANGE_FROM_REQUIRED = "Escribe la primera placa del rango."
MSG_RANGE_TO_REQUIRED = "Escribe la última placa del rango."
MSG_CITY_REQUIRED = "Elige la ciudad (para las placas que no dependen de una ciudad usa COLOMBIA)."
MSG_QUANTITY = f"La cantidad debe ser un número entre {QUANTITY_MIN} y {QUANTITY_MAX}."
MSG_RANGE_TOO_LONG = (
    "El rango tiene {count} placas y el máximo por línea es {maximum}. Divide el rango en varias líneas."
)
MSG_RANGE_QUANTITY = "La cantidad del rango {first} a {last} debe ser {expected}."
MSG_PAYMENT_METHOD = "Elige una forma de pago de la lista."
MSG_EMPTY_PEDIDO = "Agrega al menos una placa antes de enviar el pedido."
MSG_TOO_MANY_LINES = "Agregaste demasiadas placas en la última hora. Espera un rato e inténtalo de nuevo."
MSG_FILE_REQUIRED = "Elige el archivo Excel (.xlsx) del pedido para subir."
MSG_FILE_TOO_LARGE = "El archivo pesa más de 5 MB. Sube solo el Excel del pedido."
MSG_NOT_EXCEL = "Sube el Excel (.xlsx) del pedido."
MSG_NO_LINES = "El Excel no tiene placas. Llena la tabla del pedido y vuelve a subirlo."
MSG_INVALID_STATE_FILTER = "El estado del filtro no es válido. Elige uno de la lista."
MSG_PHOTO_ON_RANGE = "Las fotos de la tarjeta solo se agregan a las líneas de una placa."
MSG_PEDIDO_NOT_EDITABLE = "Este pedido ya no se puede cambiar: solo puedes corregir un pedido devuelto."


class PedidoValidationError(ValueError):
    """Bad line or submit fields; `fields` maps each to its Spanish message."""

    def __init__(self, fields: dict[str, str]) -> None:
        super().__init__(next(iter(fields.values())))
        self.fields = fields


class LineNotFoundError(LookupError):
    """No line of the user's open pedido has that id."""


class TooManyLinesError(Exception):
    """The lines would take the user past LINE_LIMIT within LINE_WINDOW."""


class EmptyPedidoError(Exception):
    """The user has no open pedido, or it has no lines."""


class InvalidFilterError(ValueError):
    """A filter of the sent pedidos list is not valid; the message is the
    Spanish one for the user."""


class PedidoNotFoundError(LookupError):
    """No sent pedido of the customer has that id (an open pedido included)."""


class PedidoNotEditableError(Exception):
    """The pedido is sent but not returned, so the customer can't change it."""


class PhotoOnRangeError(Exception):
    pass


class PhotoNotFoundError(LookupError):
    pass


class ImportFileError(ValueError):
    """The uploaded file can't be imported; `code` is the API error code and
    the message the Spanish one."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass
class PedidoLine:
    """A stored line with the duplicate warnings of its plates."""

    line: CustomerPedidoLineRecord
    warnings: list[str] = field(default_factory=list)


@dataclass
class ChangedLine:
    line: PedidoLine
    orphan_files: list[str]


@dataclass
class OpenPedido:
    """The user's open pedido; id and updated_at are None when there is none."""

    id: int | None
    updated_at: datetime | None
    lines: list[PedidoLine]


@dataclass
class SentPedido:
    pedido: CustomerPedidoRecord
    lines: list[PedidoLine]


def _range_errors(plate_type: str, first: str, last: str, quantity: int) -> dict[str, str]:
    try:
        count = count_range(plate_type, first, last)
    except PlateRangeError as exc:
        return {"plate_to": str(exc)}
    if count > QUANTITY_MAX:
        return {"plate_to": MSG_RANGE_TOO_LONG.format(count=count, maximum=QUANTITY_MAX)}
    totals = [count * plates for plates in range(1, max_plates_per_card(plate_type) + 1)]
    allowed = [total for total in totals if total <= QUANTITY_MAX]
    if quantity in allowed:
        return {}
    expected = " o ".join(str(value) for value in allowed)
    return {"quantity": MSG_RANGE_QUANTITY.format(first=first, last=last, expected=expected)}


def clean_line(line: ParsedLine, prefix: str = "") -> ParsedLine:
    """The line as it is stored: canonical plate type, cleaned plates, no
    plate_to on a placa, normalized city (required on every line). Raises
    PedidoValidationError, each field key preceded by `prefix`."""
    errors: dict[str, str] = {}
    if line.line_type not in LINE_TYPES:
        errors["line_type"] = MSG_LINE_TYPE
    plate_type = normalize_choice(line.plate_type, PLATE_TYPES)
    if plate_type is None:
        errors["plate_type"] = MSG_PLATE_TYPE
    is_range = line.line_type == "rango"

    def plate(key: str, value: str | None, missing: str) -> str | None:
        if not (value or "").strip():
            errors[key] = missing
            return None
        try:
            return validate_plate(value or "", plate_type or "")
        except ValueError as exc:
            errors[key] = str(exc)
            return None

    plate_number = plate("plate_number", line.plate_number, MSG_RANGE_FROM_REQUIRED if is_range else MSG_PLATE_REQUIRED)
    plate_to = plate("plate_to", line.plate_to, MSG_RANGE_TO_REQUIRED) if is_range else None
    if not QUANTITY_MIN <= line.quantity <= QUANTITY_MAX:
        errors["quantity"] = MSG_QUANTITY
    if plate_type and plate_number and plate_to:
        errors = {**_range_errors(plate_type, plate_number, plate_to, line.quantity), **errors}
    city = find_city(line.city)
    if city is None:
        errors["city"] = MSG_CITY_UNKNOWN if (line.city or "").strip() else MSG_CITY_REQUIRED
    if errors:
        raise PedidoValidationError({f"{prefix}{key}": message for key, message in errors.items()})
    assert plate_type is not None
    return ParsedLine(
        line_type=line.line_type, plate_type=plate_type, plate_number=plate_number, plate_to=plate_to,
        quantity=line.quantity, city=city,
    )


def _plates(line: CustomerPedidoLineRecord) -> list[str]:
    """The plates a line holds for the duplicate check: range interiors are
    not expanded."""
    plates = [line.plate_number, line.plate_to] if line.line_type == "rango" else [line.plate_number]
    return list(dict.fromkeys(p for p in plates if p))


def _warnings(line: CustomerPedidoLineRecord, matches: list[PlateMatchRecord]) -> list[str]:
    """The line's warnings: a plate the customer already sent in another
    pedido (one per pedido number), or one on another line of its own pedido."""
    warnings: list[str] = []
    for plate in _plates(line):
        holding = [m for m in matches if plate in (m.plate_number, m.plate_to)]
        numbers = dict.fromkeys(
            m.number for m in holding
            if m.status != STATUS_OPEN and m.customer_pedido_id != line.customer_pedido_id and m.number
        )
        warnings += [f"La placa {plate} ya la enviaste en el {number}." for number in numbers]
        if any(m.customer_pedido_id == line.customer_pedido_id and m.line_id != line.id for m in holding):
            warnings.append(f"La placa {plate} ya está en otra línea de este pedido.")
    return warnings


def _with_warnings(
    conn: psycopg.Connection[DictRow], lines: list[CustomerPedidoLineRecord], *, customer_id: int, user_id: int,
) -> list[PedidoLine]:
    plates = list(dict.fromkeys(p for line in lines for p in _plates(line)))
    matches = repository.find_plate_matches(conn, plates, customer_id=customer_id, user_id=user_id)
    return [PedidoLine(line=line, warnings=_warnings(line, matches)) for line in lines]


def get_open_pedido(conn: psycopg.Connection[DictRow], *, customer_id: int, user_id: int) -> OpenPedido:
    """The user's open pedido with its lines in the order added; creates
    nothing."""
    pedido = repository.get_open_pedido(conn, customer_id=customer_id, user_id=user_id)
    if pedido is None:
        return OpenPedido(id=None, updated_at=None, lines=[])
    lines = repository.list_lines(conn, pedido.id, customer_id=customer_id, user_id=user_id)
    return OpenPedido(
        id=pedido.id, updated_at=pedido.updated_at,
        lines=_with_warnings(conn, lines, customer_id=customer_id, user_id=user_id),
    )


def _check_line_limit(conn: psycopg.Connection[DictRow], adding: int, *, customer_id: int, user_id: int) -> None:
    added = repository.count_lines_added_since(conn, customer_id=customer_id, user_id=user_id, window=LINE_WINDOW)
    if added + adding > LINE_LIMIT:
        raise TooManyLinesError


def _open_pedido_id(conn: psycopg.Connection[DictRow], *, customer_id: int, user_id: int) -> int:
    """The id of the user's open pedido, created when there is none. Call it
    before any write of the transaction: when a concurrent request created it
    first, the transaction is rolled back to re-read it."""
    pedido = repository.get_open_pedido(conn, customer_id=customer_id, user_id=user_id)
    if pedido is not None:
        return pedido.id
    try:
        return repository.create_open_pedido(conn, customer_id=customer_id, user_id=user_id)
    except psycopg.errors.UniqueViolation:
        conn.rollback()
    pedido = repository.get_open_pedido(conn, customer_id=customer_id, user_id=user_id)
    assert pedido is not None
    return pedido.id


def _add(conn: psycopg.Connection[DictRow], lines: list[ParsedLine], *, customer_id: int, user_id: int) -> int:
    """Append the cleaned lines to the user's open pedido, within the line
    limit; returns the pedido id."""
    _check_line_limit(conn, len(lines), customer_id=customer_id, user_id=user_id)
    pedido_id = _open_pedido_id(conn, customer_id=customer_id, user_id=user_id)
    added = repository.add_lines(conn, pedido_id, customer_id=customer_id, user_id=user_id, lines=lines)
    assert added
    return pedido_id


def add_line(conn: psycopg.Connection[DictRow], line: ParsedLine, *, customer_id: int, user_id: int) -> PedidoLine:
    """Add one line to the user's open pedido (created when there is none).
    Raises PedidoValidationError or TooManyLinesError."""
    cleaned = clean_line(line)
    pedido_id = _add(conn, [cleaned], customer_id=customer_id, user_id=user_id)
    lines = repository.list_lines(conn, pedido_id, customer_id=customer_id, user_id=user_id)
    return _with_warnings(conn, [lines[-1]], customer_id=customer_id, user_id=user_id)[0]


def _open_line_pedido(conn: psycopg.Connection[DictRow], line_id: int, *, customer_id: int, user_id: int) -> int:
    """The id of the user's open pedido when it holds the line; raises
    LineNotFoundError otherwise, whoever's line it is."""
    pedido = repository.get_open_pedido(conn, customer_id=customer_id, user_id=user_id)
    if pedido is None:
        raise LineNotFoundError(line_id)
    lines = repository.list_lines(conn, pedido.id, customer_id=customer_id, user_id=user_id)
    if not any(line.id == line_id for line in lines):
        raise LineNotFoundError(line_id)
    return pedido.id


def _stored_line(
    conn: psycopg.Connection[DictRow], pedido_id: int, line_id: int, *, customer_id: int, user_id: int,
) -> PedidoLine:
    lines = repository.list_lines(conn, pedido_id, customer_id=customer_id, user_id=user_id)
    stored = next(stored for stored in lines if stored.id == line_id)
    return _with_warnings(conn, [stored], customer_id=customer_id, user_id=user_id)[0]


def _photos_a_range_drops(
    conn: psycopg.Connection[DictRow], line_id: int, line: ParsedLine, *, customer_id: int, user_id: int,
) -> list[str]:
    if line.line_type == repository.LINE_TYPE_PLATE:
        return []
    return repository.delete_line_photos(conn, line_id, customer_id=customer_id, user_id=user_id)


def update_line(
    conn: psycopg.Connection[DictRow], line_id: int, line: ParsedLine, *, customer_id: int, user_id: int,
) -> ChangedLine:
    """Replace one line of the user's open pedido. Raises LineNotFoundError
    or PedidoValidationError."""
    pedido_id = _open_line_pedido(conn, line_id, customer_id=customer_id, user_id=user_id)
    cleaned = clean_line(line)
    updated = repository.update_line(conn, line_id, customer_id=customer_id, user_id=user_id, line=cleaned)
    assert updated
    orphans = _photos_a_range_drops(conn, line_id, cleaned, customer_id=customer_id, user_id=user_id)
    return ChangedLine(
        line=_stored_line(conn, pedido_id, line_id, customer_id=customer_id, user_id=user_id), orphan_files=orphans,
    )


def delete_line(conn: psycopg.Connection[DictRow], line_id: int, *, customer_id: int, user_id: int) -> list[str]:
    """Delete one line of the user's open pedido; the pedido stays, even
    empty. Raises LineNotFoundError."""
    _open_line_pedido(conn, line_id, customer_id=customer_id, user_id=user_id)
    locked = repository.lock_line(conn, line_id, customer_id=customer_id, user_id=user_id)
    orphans = repository.delete_line_photos(conn, line_id, customer_id=customer_id, user_id=user_id)
    deleted = repository.delete_line(conn, line_id, customer_id=customer_id, user_id=user_id)
    assert locked and deleted
    return orphans


def read_import(data: bytes | None, logger: logging.Logger) -> list[ParsedLine]:
    """The plate lines of an uploaded pedido Excel, as parsed (not checked
    yet). Raises ImportFileError."""
    if data is None:
        raise ImportFileError("invalid_file", MSG_FILE_REQUIRED)
    if len(data) > MAX_IMPORT_BYTES:
        raise ImportFileError("file_too_large", MSG_FILE_TOO_LARGE)
    if not data.startswith((_ZIP_MAGIC, _OLE_MAGIC)):
        raise ImportFileError("invalid_file", MSG_NOT_EXCEL)
    try:
        pedido = read_uploaded_pedido(data, logger)
    except PdfExtractError as exc:
        raise ImportFileError("invalid_file", str(exc)) from None
    if not pedido.lines:
        raise ImportFileError("invalid_file", MSG_NO_LINES)
    return pedido.lines


def import_lines(
    conn: psycopg.Connection[DictRow], lines: list[ParsedLine], *, customer_id: int, user_id: int,
) -> OpenPedido:
    """Append the imported lines to the user's open pedido, all or nothing.
    Raises PedidoValidationError (keys `lines.<i>.<field>`) or
    TooManyLinesError."""
    errors: dict[str, str] = {}
    cleaned: list[ParsedLine] = []
    for index, line in enumerate(lines):
        try:
            cleaned.append(clean_line(line, prefix=f"lines.{index}."))
        except PedidoValidationError as exc:
            errors.update(exc.fields)
    if errors:
        raise PedidoValidationError(errors)
    _add(conn, cleaned, customer_id=customer_id, user_id=user_id)
    return get_open_pedido(conn, customer_id=customer_id, user_id=user_id)


def submit_open_pedido(
    conn: psycopg.Connection[DictRow], payment_method: str, *, customer_id: int, user_id: int,
) -> SentPedido:
    """Send the user's open pedido to INGSE with the payment method (any
    spelling of a PAYMENT_METHODS value). Raises PedidoValidationError or
    EmptyPedidoError."""
    method = normalize_choice(payment_method, PAYMENT_METHODS)
    if method is None:
        raise PedidoValidationError({"payment_method": MSG_PAYMENT_METHOD})
    pedido = repository.get_open_pedido(conn, customer_id=customer_id, user_id=user_id)
    if pedido is None or not repository.list_lines(conn, pedido.id, customer_id=customer_id, user_id=user_id):
        raise EmptyPedidoError
    updated = repository.update_payment_method(
        conn, pedido.id, customer_id=customer_id, user_id=user_id, payment_method=method,
    )
    submitted = repository.submit_pedido(conn, pedido.id, customer_id=customer_id, user_id=user_id)
    assert updated and submitted
    sent = repository.get_pedido(conn, pedido.id, customer_id=customer_id, user_id=user_id)
    assert sent is not None
    lines = repository.list_lines(conn, pedido.id, customer_id=customer_id, user_id=user_id)
    return SentPedido(pedido=sent, lines=_with_warnings(conn, lines, customer_id=customer_id, user_id=user_id))


# --- Sent and returned pedidos ----------------------------------------------
#
# Any user of the customer sees every pedido its users sent, and may fix and
# resend a returned one; an open pedido is never reached from here, the
# caller's own included (it answers like an unknown id).


@dataclass
class PortalPedido:
    """A sent pedido with the state its customer sees."""

    pedido: CustomerPedidoRecord
    state: CustomerState


@dataclass
class PortalPedidoDetail(PortalPedido):
    lines: list[PedidoLine]


def _with_states(conn: psycopg.Connection[DictRow], pedidos: list[CustomerPedidoRecord]) -> list[PortalPedido]:
    progress = order_progress(conn, [p.production_order_id for p in pedidos if p.production_order_id is not None])
    return [
        PortalPedido(pedido=p, state=customer_state(
            p.status, p.production_order_id,
            progress.get(p.production_order_id) if p.production_order_id is not None else None,
        ))
        for p in pedidos
    ]


def list_sent_pedidos(
    conn: psycopg.Connection[DictRow], *, customer_id: int, status: str | None, plate: str | None,
) -> list[PortalPedido]:
    """The customer's sent pedidos, the last sent first. `status` (blank =
    every one) keeps one CUSTOMER_STATES code, `plate` (blank = none) the
    pedidos with a line holding it as its plate_number or plate_to. Raises
    InvalidFilterError."""
    code = (status or "").strip() or None
    if code is not None and code not in CUSTOMER_STATES:
        raise InvalidFilterError(MSG_INVALID_STATE_FILTER)
    plate_number = clean_plate(plate or "") or None
    pedidos = _with_states(conn, repository.list_sent_pedidos(conn, customer_id=customer_id, plate=plate_number))
    return [item for item in pedidos if code is None or item.state.code == code]


def _sent_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, customer_id: int, user_id: int,
) -> CustomerPedidoRecord:
    """The customer's sent pedido; raises PedidoNotFoundError for an unknown
    id, another customer's pedido or an open one."""
    pedido = repository.get_pedido(conn, pedido_id, customer_id=customer_id, user_id=user_id)
    if pedido is None or pedido.status == STATUS_OPEN:
        raise PedidoNotFoundError(pedido_id)
    return pedido


def _returned_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, customer_id: int, user_id: int,
) -> CustomerPedidoRecord:
    """The customer's returned pedido; raises PedidoNotFoundError as
    _sent_pedido does, or PedidoNotEditableError when it is not returned."""
    pedido = _sent_pedido(conn, pedido_id, customer_id=customer_id, user_id=user_id)
    if pedido.status != STATUS_RETURNED:
        raise PedidoNotEditableError(pedido_id)
    return pedido


def get_sent_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, customer_id: int, user_id: int,
) -> PortalPedidoDetail:
    """One sent pedido with its state and its lines in the order added.
    Raises PedidoNotFoundError."""
    pedido = _sent_pedido(conn, pedido_id, customer_id=customer_id, user_id=user_id)
    lines = repository.list_lines(conn, pedido_id, customer_id=customer_id, user_id=user_id)
    return PortalPedidoDetail(
        pedido=pedido, state=_with_states(conn, [pedido])[0].state,
        lines=_with_warnings(conn, lines, customer_id=customer_id, user_id=user_id),
    )


def update_returned_payment_method(
    conn: psycopg.Connection[DictRow], pedido_id: int, payment_method: str, *, customer_id: int, user_id: int,
) -> PortalPedidoDetail:
    """Change the payment method of a returned pedido (any spelling of a
    PAYMENT_METHODS value). Raises PedidoNotFoundError,
    PedidoNotEditableError or PedidoValidationError."""
    _returned_pedido(conn, pedido_id, customer_id=customer_id, user_id=user_id)
    method = normalize_choice(payment_method, PAYMENT_METHODS)
    if method is None:
        raise PedidoValidationError({"payment_method": MSG_PAYMENT_METHOD})
    if not repository.update_payment_method(
        conn, pedido_id, customer_id=customer_id, user_id=user_id, payment_method=method,
    ):
        raise PedidoNotEditableError(pedido_id)
    return get_sent_pedido(conn, pedido_id, customer_id=customer_id, user_id=user_id)


def add_returned_line(
    conn: psycopg.Connection[DictRow], pedido_id: int, line: ParsedLine, *, customer_id: int, user_id: int,
) -> PedidoLine:
    """Add one line to a returned pedido, within the line limit of the user
    who created it. Raises PedidoNotFoundError, PedidoNotEditableError,
    PedidoValidationError or TooManyLinesError."""
    pedido = _returned_pedido(conn, pedido_id, customer_id=customer_id, user_id=user_id)
    cleaned = clean_line(line)
    _check_line_limit(conn, 1, customer_id=customer_id, user_id=pedido.created_by)
    if not repository.add_lines(conn, pedido_id, customer_id=customer_id, user_id=user_id, lines=[cleaned]):
        raise PedidoNotEditableError(pedido_id)
    lines = repository.list_lines(conn, pedido_id, customer_id=customer_id, user_id=user_id)
    return _with_warnings(conn, [lines[-1]], customer_id=customer_id, user_id=user_id)[0]


def _check_returned_line(
    conn: psycopg.Connection[DictRow], pedido_id: int, line_id: int, *, customer_id: int, user_id: int,
) -> None:
    """Raise as _returned_pedido does, or LineNotFoundError unless the line
    is on that pedido."""
    _returned_pedido(conn, pedido_id, customer_id=customer_id, user_id=user_id)
    lines = repository.list_lines(conn, pedido_id, customer_id=customer_id, user_id=user_id)
    if not any(stored.id == line_id for stored in lines):
        raise LineNotFoundError(line_id)


def update_returned_line(
    conn: psycopg.Connection[DictRow], pedido_id: int, line_id: int, line: ParsedLine, *, customer_id: int,
    user_id: int,
) -> ChangedLine:
    """Replace one line of a returned pedido. Raises PedidoNotFoundError,
    PedidoNotEditableError, LineNotFoundError or PedidoValidationError."""
    _check_returned_line(conn, pedido_id, line_id, customer_id=customer_id, user_id=user_id)
    cleaned = clean_line(line)
    if not repository.update_line(conn, line_id, customer_id=customer_id, user_id=user_id, line=cleaned):
        raise PedidoNotEditableError(pedido_id)
    orphans = _photos_a_range_drops(conn, line_id, cleaned, customer_id=customer_id, user_id=user_id)
    return ChangedLine(
        line=_stored_line(conn, pedido_id, line_id, customer_id=customer_id, user_id=user_id), orphan_files=orphans,
    )


def delete_returned_line(
    conn: psycopg.Connection[DictRow], pedido_id: int, line_id: int, *, customer_id: int, user_id: int,
) -> list[str]:
    """Delete one line of a returned pedido; the pedido stays, even empty.
    Raises PedidoNotFoundError, PedidoNotEditableError or LineNotFoundError."""
    _check_returned_line(conn, pedido_id, line_id, customer_id=customer_id, user_id=user_id)
    if not repository.lock_line(conn, line_id, customer_id=customer_id, user_id=user_id):
        raise PedidoNotEditableError(pedido_id)
    orphans = repository.delete_line_photos(conn, line_id, customer_id=customer_id, user_id=user_id)
    if not repository.delete_line(conn, line_id, customer_id=customer_id, user_id=user_id):
        raise PedidoNotEditableError(pedido_id)
    return orphans


def resubmit_returned_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, customer_id: int, user_id: int,
) -> PortalPedidoDetail:
    """Send a returned pedido to INGSE again, with the same number. Raises
    PedidoNotFoundError, PedidoNotEditableError or EmptyPedidoError."""
    _returned_pedido(conn, pedido_id, customer_id=customer_id, user_id=user_id)
    if not repository.list_lines(conn, pedido_id, customer_id=customer_id, user_id=user_id):
        raise EmptyPedidoError
    if not repository.submit_pedido(conn, pedido_id, customer_id=customer_id, user_id=user_id):
        raise PedidoNotEditableError(pedido_id)
    return get_sent_pedido(conn, pedido_id, customer_id=customer_id, user_id=user_id)


# --- Photos of the ownership card --------------------------------------------


def _editable_line_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int | None, line_id: int, *, customer_id: int, user_id: int,
) -> int:
    if pedido_id is None:
        return _open_line_pedido(conn, line_id, customer_id=customer_id, user_id=user_id)
    _check_returned_line(conn, pedido_id, line_id, customer_id=customer_id, user_id=user_id)
    return pedido_id


def check_photo_line(
    conn: psycopg.Connection[DictRow], pedido_id: int | None, line_id: int, *, customer_id: int, user_id: int,
) -> int:
    holder = _editable_line_pedido(conn, pedido_id, line_id, customer_id=customer_id, user_id=user_id)
    lines = repository.list_lines(conn, holder, customer_id=customer_id, user_id=user_id)
    if not any(line.id == line_id and line.line_type == repository.LINE_TYPE_PLATE for line in lines):
        raise PhotoOnRangeError(line_id)
    return holder


def save_line_photo(
    conn: psycopg.Connection[DictRow], pedido_id: int | None, line_id: int, side: str, file_name: str, *,
    customer_id: int, user_id: int,
) -> ChangedLine:
    holder = check_photo_line(conn, pedido_id, line_id, customer_id=customer_id, user_id=user_id)
    if not repository.lock_plate_line(conn, line_id, customer_id=customer_id, user_id=user_id):
        raise LineNotFoundError(line_id)
    replaced = repository.delete_line_photos(
        conn, line_id, customer_id=customer_id, user_id=user_id, sides=[side],
    )
    repository.insert_line_photo(conn, line_id, side, file_name=file_name, uploaded_by=user_id)
    return ChangedLine(
        line=_stored_line(conn, holder, line_id, customer_id=customer_id, user_id=user_id), orphan_files=replaced,
    )


def delete_line_photo(
    conn: psycopg.Connection[DictRow], pedido_id: int | None, line_id: int, side: str, *, customer_id: int,
    user_id: int,
) -> list[str]:
    _editable_line_pedido(conn, pedido_id, line_id, customer_id=customer_id, user_id=user_id)
    repository.lock_line(conn, line_id, customer_id=customer_id, user_id=user_id)
    removed = repository.delete_line_photos(
        conn, line_id, customer_id=customer_id, user_id=user_id, sides=[side],
    )
    if not removed:
        raise PhotoNotFoundError(line_id)
    return removed


def line_photo_file(
    conn: psycopg.Connection[DictRow], pedido_id: int | None, line_id: int, side: str, *, customer_id: int,
    user_id: int,
) -> str:
    if pedido_id is None:
        holder = _open_line_pedido(conn, line_id, customer_id=customer_id, user_id=user_id)
    else:
        holder = _sent_pedido(conn, pedido_id, customer_id=customer_id, user_id=user_id).id
    name = repository.get_line_photo_file(conn, holder, line_id, side, customer_id=customer_id, user_id=user_id)
    if name is None:
        raise PhotoNotFoundError(line_id)
    return name
