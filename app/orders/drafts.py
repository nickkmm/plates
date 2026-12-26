"""Order drafts and plate lookups: what an uploaded pedido or an approved
declaration says, before anything is saved.

draft_from_pedido and draft_from_declaration build the order a person then
reviews and completes, for POST /api/order-drafts. lookup_plates tells which orders already hold each plate
of a pedido, for POST /api/plate-lookups (the *Buscar por archivo* panel of
the Next.js /orders).

Everything here only reads, on the caller's connection. What the source left
blank or ambiguous stays None and, when the person has to settle it, earns a
Spanish notice on its field: never a guess, so a wrong value can't ride along unnoticed.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal

import psycopg
from psycopg.rows import DictRow

from app.customers import repository as customers_repository
from app.declarations.repository import DeclarationCardRecord, DeclarationRecord
from app.declarations.service import ACTING_AS_GESTOR
from app.orders import repository as orders_repository
from app.orders import service
from app.orders.customer_pedidos import current_tariffs, usable_customer_pedido
from app.orders.pdf_extract import ParsedPedido
from app.orders.service import DRAFT_CUSTOMER_FIELDS, DraftCustomer, OrderHeader
from app.pricing import repository as pricing_repository
from app.shared.cities import find_city
from app.shared.normalize import (
    _CITY_SPECIFIC_TYPES,
    PAYMENT_METHODS,
    PLATE_TYPES,
    clean_plate,
    is_real_plate,
    normalize_choice,
    normalize_plate_type,
    normalize_requested_by,
)
from app.shared.normalize_fields import normalize_order_number


@dataclass
class PrefilledLine:
    """One plate line of a draft; None is what the person still has to fill
    in (or doesn't apply)."""

    line_type: str
    plate_type: str | None
    plate_number: str | None
    plate_to: str | None
    quantity: int
    city: str | None
    reason: str | None = None
    vehicle_brand: str | None = None
    unit_price: Decimal | None = None


@dataclass
class DraftNotice:
    """What the person has to settle (Spanish `message`) and where: `field`
    is a key of the save's field errors (`payment_method`,
    `lines.<i>.city`, i the 0-based index), None when it is about no single
    field."""

    field: str | None
    message: str


@dataclass
class PrefilledOrder:
    """An order pre-filled from a pedido or a declaration, with the notices
    for the person who completes it. `customer_id` is the stored customer it
    is for, None when there is none yet. `existing_orders` already carry its
    order number; `exempt_plates` are the declaration's plates, which
    create_order doesn't count as duplicates."""

    header: OrderHeader
    customer: DraftCustomer
    lines: list[PrefilledLine]
    notices: list[DraftNotice]
    customer_id: int | None = None
    existing_orders: list[orders_repository.OrderSummary] = field(default_factory=list)
    declaration_id: int | None = None
    exempt_plates: list[str] = field(default_factory=list)
    customer_pedido_id: int | None = None


@dataclass
class PlateLookup:
    """A plate of a pedido and the rows of find_orders_for_plate, one per
    saved plate: an order holding it twice is there twice."""

    plate_number: str
    matches: list[dict]

    @property
    def orders(self) -> list[dict]:
        """The matches with each order once."""
        return list({match["order_id"]: match for match in self.matches}.values())


def _customer_named(
    conn: psycopg.Connection[DictRow], name: str,
) -> customers_repository.CustomerRecord | None:
    """The stored customer the save would reuse for this name."""
    return customers_repository.find_customer(conn, name) if name else None


def _file_order_number(value: str) -> str | None:
    try:
        return normalize_order_number(value)
    except ValueError:
        return None


def _order_number_notices(message: str) -> list[DraftNotice]:
    return [] if service.assigns_order_number() else [DraftNotice("order_number", message)]


def _orders_with_typed_number(
    conn: psycopg.Connection[DictRow], order_number: str | None,
) -> list[orders_repository.OrderSummary]:
    if order_number is None or service.assigns_order_number():
        return []
    return service.orders_with_number(conn, order_number)


def _unknown_city_notice(index: int, city: str | None) -> list[DraftNotice]:
    if not city or find_city(city):
        return []
    return [DraftNotice(
        f"lines.{index}.city", f"La ciudad «{city}» no está en la lista. Elígela antes de guardar.",
    )]


def draft_from_pedido(conn: psycopg.Connection[DictRow], pedido: ParsedPedido) -> PrefilledOrder:
    """The draft of a parsed pedido, with the orders already using its number.

    The fields no pedido prints (the receipt, the customer's type, document
    type, relation, email and address) stay None. City is stored per plate,
    so each line just carries its own, exactly as the file has it.
    """
    notices: list[DraftNotice] = []
    order_number = _file_order_number(pedido.order_number)
    if not order_number:
        notices += _order_number_notices("No pudimos leer el N.º de pedido. Escríbelo antes de guardar.")
    if pedido.order_date is None:
        notices.append(DraftNotice("order_date", "No pudimos leer la fecha del pedido. Elígela antes de guardar."))
    elif pedido.order_date.isoformat() > service.today_iso():
        notices.append(DraftNotice(
            "order_date",
            f"La fecha del archivo ({pedido.order_date:%d/%m/%Y}) es futura. Corrígela antes de guardar.",
        ))
    if not pedido.requested_by:
        notices.append(DraftNotice("requested_by", "No pudimos leer el cliente. Elígelo antes de guardar."))

    # normalize_choice never invents a value: blank OR an unrecognized value
    # both come back None here, and both cases get the same notice -- the
    # person always picks it from the dropdown themselves rather than trust
    # a guess.
    payment_method = normalize_choice(pedido.payment_method, PAYMENT_METHODS)
    if not payment_method:
        notices.append(DraftNotice(
            "payment_method", "El archivo no indica la forma de pago. Elígela antes de guardar.",
        ))
    notices += [
        DraftNotice(
            f"lines.{index}.plate_type", "El archivo no marca el tipo de placa. Elígelo antes de guardar.",
        )
        for index, line in enumerate(pedido.lines) if not line.plate_type
    ]
    for index, line in enumerate(pedido.lines):
        notices += _unknown_city_notice(index, line.city)
    customer = _customer_named(conn, pedido.requested_by)

    return PrefilledOrder(
        header=OrderHeader(
            order_date=pedido.order_date.isoformat() if pedido.order_date else None,
            order_number=order_number,
            requested_by=pedido.requested_by or None,
            payment_method=payment_method,
            tracking_number=pedido.tracking_number or None,
            client_order_number=pedido.client_order_number or None,
            delivery_date=pedido.delivery_date.isoformat() if pedido.delivery_date else None,
            payment_date=pedido.payment_date.isoformat() if pedido.payment_date else None,
            dispatched_by=pedido.dispatched_by or None,
            received_by=pedido.received_by or None,
            notes=pedido.notes or None,
        ),
        customer=DraftCustomer(
            document_number=pedido.customer_document_number or None, phone=pedido.customer_phone or None,
        ),
        lines=[
            PrefilledLine(
                line_type=line.line_type, plate_type=line.plate_type or None,
                plate_number=line.plate_number or None, plate_to=line.plate_to or None,
                quantity=line.quantity, city=find_city(line.city),
            )
            for line in pedido.lines
        ],
        notices=notices,
        customer_id=customer.id if customer else None,
        existing_orders=_orders_with_typed_number(conn, order_number),
    )


def _declaration_customer(
    conn: psycopg.Connection[DictRow], declaration: DeclarationRecord, cards: list[DeclarationCardRecord],
) -> customers_repository.CustomerRecord | None:
    """The declarant as a customer record: the gestor when a gestor filled the
    form in, otherwise the customer the cards were linked to on approval (the
    owner / possessor who declared)."""
    if declaration.acting_as == ACTING_AS_GESTOR:
        return customers_repository.get_customer(conn, declaration.gestor_id) if declaration.gestor_id else None
    for card in cards:
        if card.customer_id:
            return customers_repository.get_customer(conn, card.customer_id)
    return None


def draft_from_declaration(conn: psycopg.Connection[DictRow], declaration_id: int) -> PrefilledOrder:
    """The draft of an approved declaration, one line per card. Raises
    DeclarationNotFoundError / DeclarationUnusableError
    (service.usable_declaration).

    order_number and payment_method stay None (staff decide them); the city of
    each line is the card's "matriculado en" (None when the card has none, and
    staff fill it in); unit_price is the current tariff for the card's type
    when there is one.
    """
    declaration, cards = service.usable_declaration(conn, declaration_id)
    prices = pricing_repository.current_prices(conn)
    notices = [
        *_order_number_notices("Escribe el N.º de pedido."),
        DraftNotice("payment_method", "Elige la forma de pago."),
    ]

    declarant = declaration.submitted_data.get("declarant") or {}
    declared_name = normalize_requested_by(str(declarant.get("name") or ""))
    customer = _declaration_customer(conn, declaration, cards) or _customer_named(conn, declared_name)
    if customer is not None:
        requested_by = customer.name
        draft_customer = DraftCustomer(**{name: getattr(customer, name) or None for name in DRAFT_CUSTOMER_FIELDS})
    else:
        requested_by = declared_name
        draft_customer = DraftCustomer()
        notices.append(DraftNotice(
            "requested_by",
            "El cliente de esta declaración no está entre los clientes guardados. "
            "Revisa el nombre y completa sus datos.",
        ))

    lines: list[PrefilledLine] = []
    for index, card in enumerate(cards):
        plate_type = normalize_plate_type(card.vehicle_type)
        city = find_city(card.registered_in)
        unknown_city = _unknown_city_notice(index, card.registered_in)
        notices += unknown_city
        if plate_type not in PLATE_TYPES:
            plate_type = None
            notices.append(DraftNotice(
                f"lines.{index}.plate_type",
                "La tarjeta de propiedad no tiene un tipo de placa reconocido. Elígelo antes de guardar.",
            ))
        elif plate_type in _CITY_SPECIFIC_TYPES and not city and not unknown_city:
            notices.append(DraftNotice(
                f"lines.{index}.city", f"Completa la ciudad: las placas de {plate_type} son de una ciudad específica.",
            ))
        lines.append(PrefilledLine(
            line_type="placa", plate_type=plate_type, plate_number=card.plate_number, plate_to=None,
            quantity=card.plate_quantity, city=city, reason=card.reason,
            vehicle_brand=card.vehicle_brand or None,
            unit_price=prices.get(plate_type) if plate_type else None,
        ))
    return PrefilledOrder(
        header=OrderHeader(order_date=service.today_iso(), requested_by=requested_by or None),
        customer=draft_customer, lines=lines, notices=notices,
        customer_id=customer.id if customer else None, declaration_id=declaration.id,
        exempt_plates=service.declaration_plates(cards),
    )


def _customer_pedido_line_notices(index: int, plate_type: str | None, city: str | None) -> list[DraftNotice]:
    if plate_type is None:
        return [DraftNotice(f"lines.{index}.plate_type", "El cliente no marcó el tipo de placa. Elígelo antes de guardar.")]
    if plate_type in _CITY_SPECIFIC_TYPES and not city:
        return [DraftNotice(
            f"lines.{index}.city", f"Completa la ciudad: las placas de {plate_type} son de una ciudad específica.",
        )]
    return []


def draft_from_customer_pedido(conn: psycopg.Connection[DictRow], customer_pedido_id: int) -> PrefilledOrder:
    pedido = usable_customer_pedido(conn, customer_pedido_id)
    prices = current_tariffs(conn)
    notices = _order_number_notices("Escribe el N.º de pedido.")
    payment_method = normalize_choice(pedido.payment_method, PAYMENT_METHODS)
    if not payment_method:
        notices.append(DraftNotice("payment_method", "Elige la forma de pago."))

    customer = customers_repository.get_customer(conn, pedido.customer_id)
    draft_customer = (
        DraftCustomer(**{name: getattr(customer, name) or None for name in DRAFT_CUSTOMER_FIELDS})
        if customer is not None else DraftCustomer()
    )

    lines: list[PrefilledLine] = []
    for index, line in enumerate(pedido.lines):
        plate_type = line.plate_type if line.plate_type in PLATE_TYPES else None
        notices += _customer_pedido_line_notices(index, plate_type, line.city)
        lines.append(PrefilledLine(
            line_type=line.line_type, plate_type=plate_type, plate_number=line.plate_number or None,
            plate_to=line.plate_to or None, quantity=line.quantity, city=line.city or None,
            unit_price=prices.get(plate_type) if plate_type else None,
        ))
    return PrefilledOrder(
        header=OrderHeader(
            order_date=service.today_iso(), requested_by=customer.name if customer else None,
            payment_method=payment_method, client_order_number=pedido.number,
        ),
        customer=draft_customer, lines=lines, notices=notices,
        customer_id=customer.id if customer else None, customer_pedido_id=pedido.id,
    )


def lookup_plates(conn: psycopg.Connection[DictRow], pedido: ParsedPedido) -> list[PlateLookup]:
    """Each distinct real plate of a pedido (both ends of a range), cleaned
    and in document order, with the live orders that hold it. Only the lines
    matter, so an unreadable header is fine."""
    plates = dict.fromkeys(
        clean_plate(raw)
        for line in pedido.lines
        for raw in (line.plate_number, line.plate_to)
        if is_real_plate(raw)
    )
    return [PlateLookup(plate, orders_repository.find_orders_for_plate(conn, plate)) for plate in plates]
