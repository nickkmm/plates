from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal

import psycopg
from psycopg.rows import DictRow

from app.orders.customer_pedidos import (
    MAX_CUSTOMER_PEDIDO_ID,
    CustomerPedidoSource,
    CustomerSummary,
    WaitingCustomerPedido,
    WaitingCustomerPedidos,
    current_tariffs,
    customer_summaries,
)
from app.orders.drafts import lookup_plates
from app.orders.pdf_extract import ParsedLine, ParsedPedido
from app.orders.service import order_progress
from app.portal import repository
from app.portal.repository import (
    STAFF_TABS,
    STATUS_RETURNED,
    TAB_ATTENDED,
    TAB_RETURNED,
    TAB_TO_ATTEND,
    CustomerPedidoLineRecord,
    StaffPedidoRecord,
)
from app.portal.service import (
    STATE_ATTENDED,
    InvalidFilterError,
    PedidoNotFoundError,
    PedidoValidationError,
    check_transition,
    pedido_state,
)
from app.shared.normalize import PLATE_TYPES, clean_plate, is_real_plate, validate_plate

RETURN_NOTE_MAX_LENGTH = 1000
MSG_INVALID_TAB = "La pestaña no es válida. Elige Por atender, Devueltos o Atendidos."
MSG_RETURN_ONLY = "Solo puedes devolver el pedido para corregir. Recarga la página e inténtalo de nuevo."
MSG_RETURN_NOTE_REQUIRED = "Escribe qué debe corregir el cliente antes de devolver el pedido."
MSG_RETURN_NOTE_TOO_LONG = (
    f"La nota puede tener hasta {RETURN_NOTE_MAX_LENGTH} caracteres. Acórtala e inténtalo de nuevo."
)
MSG_NO_PLATE_TYPE = "El cliente no marcó el tipo de placa."

_STATE_TABS = {"submitted": TAB_TO_ATTEND, STATUS_RETURNED: TAB_RETURNED, STATE_ATTENDED: TAB_ATTENDED}


@dataclass
class StaffPedidoItem:
    pedido: StaffPedidoRecord
    tab: str
    customer: CustomerSummary | None
    order_number: str | None


@dataclass
class StaffPedidoList:
    items: list[StaffPedidoItem]
    counts: dict[str, int]


@dataclass
class PlateOrder:
    id: int
    order_number: str
    order_date: date
    customer: str
    production_status: str


@dataclass
class StaffPedidoLine:
    line: CustomerPedidoLineRecord
    unit_price: Decimal | None
    estimated_value: Decimal | None
    other_orders: list[PlateOrder] = field(default_factory=list)
    format_warnings: list[str] = field(default_factory=list)


@dataclass
class StaffPedidoDetail:
    item: StaffPedidoItem
    lines: list[StaffPedidoLine]
    estimated_total: Decimal
    missing_tariff: bool


def tab_of(pedido: StaffPedidoRecord) -> str:
    return _STATE_TABS[pedido_state(pedido.status, pedido.production_order_id)]


def _items(conn: psycopg.Connection[DictRow], pedidos: list[StaffPedidoRecord]) -> list[StaffPedidoItem]:
    customers = customer_summaries(conn, [p.customer_id for p in pedidos])
    progress = order_progress(conn, [p.production_order_id for p in pedidos if p.production_order_id is not None])
    return [
        StaffPedidoItem(
            pedido=p, tab=tab_of(p), customer=customers.get(p.customer_id),
            order_number=progress[p.production_order_id].order_number
            if p.production_order_id is not None and p.production_order_id in progress else None,
        )
        for p in pedidos
    ]


def list_pedidos(conn: psycopg.Connection[DictRow], tab: str | None) -> StaffPedidoList:
    chosen = (tab or "").strip() or TAB_TO_ATTEND
    if chosen not in STAFF_TABS:
        raise InvalidFilterError(MSG_INVALID_TAB)
    return StaffPedidoList(
        items=_items(conn, repository.list_staff_pedidos(conn, chosen)),
        counts=repository.count_staff_pedidos(conn),
    )


def _line_plates(line: CustomerPedidoLineRecord) -> list[str]:
    return [raw for raw in (line.plate_number, line.plate_to) if is_real_plate(raw)]


def _format_warnings(line: CustomerPedidoLineRecord) -> list[str]:
    if line.plate_type not in PLATE_TYPES:
        return [MSG_NO_PLATE_TYPE]
    warnings = []
    for raw in _line_plates(line):
        try:
            validate_plate(raw, line.plate_type)
        except ValueError as exc:
            warnings.append(str(exc))
    return warnings


def _other_orders(
    conn: psycopg.Connection[DictRow], lines: list[CustomerPedidoLineRecord], own_order_id: int | None,
) -> dict[str, list[PlateOrder]]:
    pedido = ParsedPedido(lines=[ParsedLine(
        line_type=line.line_type, plate_type=line.plate_type, plate_number=line.plate_number,
        plate_to=line.plate_to, quantity=line.quantity, city=line.city,
    ) for line in lines])
    return {
        lookup.plate_number: [
            PlateOrder(
                id=o["order_id"], order_number=o["order_number"], order_date=o["order_date"],
                customer=o["requested_by"], production_status=o["production_status"],
            )
            for o in lookup.orders if o["order_id"] != own_order_id
        ]
        for lookup in lookup_plates(conn, pedido)
    }


def _staff_line(
    line: CustomerPedidoLineRecord, tariffs: dict[str, Decimal], other_orders: dict[str, list[PlateOrder]],
) -> StaffPedidoLine:
    unit_price = tariffs.get(line.plate_type)
    orders = {
        order.id: order for raw in _line_plates(line) for order in other_orders.get(clean_plate(raw), [])
    }
    return StaffPedidoLine(
        line=line, unit_price=unit_price,
        estimated_value=unit_price * line.quantity if unit_price is not None else None,
        other_orders=list(orders.values()), format_warnings=_format_warnings(line),
    )


def _known_id(pedido_id: int) -> int:
    if not 0 < pedido_id <= MAX_CUSTOMER_PEDIDO_ID:
        raise PedidoNotFoundError(pedido_id)
    return pedido_id


def get_pedido(conn: psycopg.Connection[DictRow], pedido_id: int) -> StaffPedidoDetail:
    pedido = repository.get_staff_pedido(conn, _known_id(pedido_id))
    if pedido is None:
        raise PedidoNotFoundError(pedido_id)
    records = repository.list_staff_lines(conn, pedido_id)
    tariffs = current_tariffs(conn)
    other_orders = _other_orders(conn, records, pedido.production_order_id)
    lines = [_staff_line(line, tariffs, other_orders) for line in records]
    return StaffPedidoDetail(
        item=_items(conn, [pedido])[0], lines=lines,
        estimated_total=sum((line.estimated_value or Decimal(0) for line in lines), Decimal(0)),
        missing_tariff=any(line.estimated_value is None for line in lines),
    )


def line_photo_file(conn: psycopg.Connection[DictRow], pedido_id: int, line_id: int, side: str) -> str:
    name = repository.get_staff_line_photo_file(conn, pedido_id, line_id, side)
    if name is None:
        raise PedidoNotFoundError(pedido_id)
    return name


def _return_note(status: object, note: object) -> str:
    if status != STATUS_RETURNED:
        raise PedidoValidationError({"status": MSG_RETURN_ONLY})
    cleaned = note.strip() if isinstance(note, str) else ""
    if not cleaned:
        raise PedidoValidationError({"return_note": MSG_RETURN_NOTE_REQUIRED})
    if len(cleaned) > RETURN_NOTE_MAX_LENGTH:
        raise PedidoValidationError({"return_note": MSG_RETURN_NOTE_TOO_LONG})
    return cleaned


def return_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, status: object, note: object, user_id: int,
) -> StaffPedidoDetail:
    cleaned = _return_note(status, note)
    pedido = repository.lock_sent_pedido(conn, _known_id(pedido_id))
    if pedido is None:
        raise PedidoNotFoundError(pedido_id)
    check_transition(pedido_state(pedido.status, pedido.production_order_id), STATUS_RETURNED)
    returned = repository.return_pedido(conn, pedido_id, returned_by=user_id, return_note=cleaned)
    assert returned
    return get_pedido(conn, pedido_id)


def _source(pedido: repository.CustomerPedidoRecord, lines: list[CustomerPedidoLineRecord]) -> CustomerPedidoSource:
    assert pedido.number is not None
    return CustomerPedidoSource(
        id=pedido.id, customer_id=pedido.customer_id, number=pedido.number, payment_method=pedido.payment_method,
        returned=pedido.status == STATUS_RETURNED, production_order_id=pedido.production_order_id,
        lines=[ParsedLine(
            line_type=line.line_type, plate_type=line.plate_type, plate_number=line.plate_number,
            plate_to=line.plate_to, quantity=line.quantity, city=line.city,
        ) for line in lines],
    )


class PortalCustomerPedidoGateway:
    def read(
        self, conn: psycopg.Connection[DictRow], pedido_id: int, *, lock: bool,
    ) -> CustomerPedidoSource | None:
        pedido = repository.lock_sent_pedido(conn, pedido_id) if lock else repository.get_staff_pedido(conn, pedido_id)
        if pedido is None:
            return None
        return _source(pedido, repository.list_staff_lines(conn, pedido_id))

    def attend(
        self, conn: psycopg.Connection[DictRow], pedido_id: int, *, order_id: int, user_id: int | None,
    ) -> bool:
        return repository.attend_pedido(conn, pedido_id, production_order_id=order_id, attended_by=user_id)

    def waiting(self, conn: psycopg.Connection[DictRow], *, limit: int) -> WaitingCustomerPedidos:
        records = repository.latest_waiting_pedidos(conn, limit)
        return WaitingCustomerPedidos(
            count=records[0].waiting_count if records else 0,
            latest=[
                WaitingCustomerPedido(id=record.id, number=record.number, submitted_at=record.submitted_at)
                for record in records
            ],
        )
