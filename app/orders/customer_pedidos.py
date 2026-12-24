from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal
from typing import Protocol

import psycopg
from psycopg.rows import DictRow

from app.customers import repository as customers_repository
from app.orders import repository as orders_repository
from app.orders.pdf_extract import ParsedLine
from app.pricing import repository as pricing_repository

MAX_CUSTOMER_PEDIDO_ID = 2_147_483_647
MSG_CUSTOMER_PEDIDO_NOT_FOUND = "No encontramos ese pedido de cliente. Búscalo en la lista de pedidos de clientes."
MSG_CUSTOMER_PEDIDO_RETURNED = (
    "Este pedido de cliente está devuelto para corregir. Espera a que el cliente lo envíe de nuevo."
)
MSG_CUSTOMER_PEDIDO_ATTENDED = (
    "El pedido de cliente {number} ya fue atendido con el pedido {order_number}. "
    "Ábrelo desde la lista de pedidos."
)
MSG_CUSTOMER_PEDIDO_TAKEN = (
    "Otra persona acaba de atender este pedido de cliente. Revisa la lista de pedidos de clientes."
)
MSG_CUSTOMER_PEDIDO_WITH_OTHER_SOURCE = (
    "Un pedido de cliente no se puede guardar junto con una declaración ni reemplazar otro pedido."
)


@dataclass
class CustomerPedidoSource:
    id: int
    customer_id: int
    number: str
    payment_method: str | None
    returned: bool
    production_order_id: int | None
    lines: list[ParsedLine] = field(default_factory=list)


@dataclass
class WaitingCustomerPedido:
    id: int
    number: str
    submitted_at: datetime


@dataclass
class WaitingCustomerPedidos:
    count: int
    latest: list[WaitingCustomerPedido] = field(default_factory=list)


class CustomerPedidoGateway(Protocol):
    def read(
        self, conn: psycopg.Connection[DictRow], pedido_id: int, *, lock: bool,
    ) -> CustomerPedidoSource | None: ...

    def attend(
        self, conn: psycopg.Connection[DictRow], pedido_id: int, *, order_id: int, user_id: int | None,
    ) -> bool: ...

    def waiting(self, conn: psycopg.Connection[DictRow], *, limit: int) -> WaitingCustomerPedidos: ...


class CustomerPedidoNotFoundError(LookupError):
    def __init__(self) -> None:
        super().__init__(MSG_CUSTOMER_PEDIDO_NOT_FOUND)
        self.message = MSG_CUSTOMER_PEDIDO_NOT_FOUND


class CustomerPedidoUnusableError(Exception):
    def __init__(self, message: str, attended_order: dict | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.attended_order = attended_order


@dataclass
class CustomerSummary:
    id: int
    name: str
    document_type: str | None
    document_number: str | None


_gateways: list[CustomerPedidoGateway] = []


def register_gateway(gateway: CustomerPedidoGateway) -> None:
    _gateways[:] = [gateway]


def gateway() -> CustomerPedidoGateway | None:
    return _gateways[0] if _gateways else None


def read_customer_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, lock: bool = False,
) -> CustomerPedidoSource:
    source = gateway()
    in_range = 0 < pedido_id <= MAX_CUSTOMER_PEDIDO_ID
    pedido = source.read(conn, pedido_id, lock=lock) if source is not None and in_range else None
    if pedido is None:
        raise CustomerPedidoNotFoundError()
    return pedido


def customer_summaries(conn: psycopg.Connection[DictRow], customer_ids: Iterable[int]) -> dict[int, CustomerSummary]:
    summaries: dict[int, CustomerSummary] = {}
    for customer_id in dict.fromkeys(customer_ids):
        customer = customers_repository.get_customer(conn, customer_id)
        if customer is not None:
            summaries[customer_id] = CustomerSummary(
                id=customer.id, name=customer.name, document_type=customer.document_type,
                document_number=customer.document_number,
            )
    return summaries


def waiting_customer_pedidos(conn: psycopg.Connection[DictRow], *, limit: int) -> WaitingCustomerPedidos:
    source = gateway()
    return source.waiting(conn, limit=limit) if source is not None else WaitingCustomerPedidos(count=0)


def current_tariffs(conn: psycopg.Connection[DictRow]) -> dict[str, Decimal]:
    return pricing_repository.current_prices(conn)


def _attended_error(conn: psycopg.Connection[DictRow], pedido: CustomerPedidoSource) -> CustomerPedidoUnusableError:
    assert pedido.production_order_id is not None
    order, _ = orders_repository.order_detail(conn, pedido.production_order_id)
    order_number = order["order_number"] if order else str(pedido.production_order_id)
    return CustomerPedidoUnusableError(
        MSG_CUSTOMER_PEDIDO_ATTENDED.format(number=pedido.number, order_number=order_number),
        {"id": pedido.production_order_id, "order_number": order_number},
    )


def usable_customer_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, lock: bool = False,
) -> CustomerPedidoSource:
    pedido = read_customer_pedido(conn, pedido_id, lock=lock)
    if pedido.production_order_id is not None:
        raise _attended_error(conn, pedido)
    if pedido.returned:
        raise CustomerPedidoUnusableError(MSG_CUSTOMER_PEDIDO_RETURNED)
    return pedido


def attend_customer_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, order_id: int, user_id: int | None,
) -> None:
    source = gateway()
    if source is None or not source.attend(conn, pedido_id, order_id=order_id, user_id=user_id):
        raise CustomerPedidoUnusableError(MSG_CUSTOMER_PEDIDO_TAKEN)
