"""Order drafts and plate lookups: what an uploaded pedido or an approved
declaration says, before anything is saved.

draft_from_pedido and draft_from_declaration build the order a person then
reviews and completes, shared by the Jinja /ingest form and POST
/api/order-drafts. lookup_plates tells which orders already hold each plate
of a pedido, shared by /records/search-pdf and POST /api/plate-lookups.

Everything here only reads, on the caller's connection. What the source left
blank or ambiguous stays None and, when the person has to settle it, earns a
Spanish notice: never a guess, so a wrong value can't ride along unnoticed.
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
from app.orders.pdf_extract import ParsedPedido
from app.orders.service import DRAFT_CUSTOMER_FIELDS, DraftCustomer, OrderHeader
from app.pricing import repository as pricing_repository
from app.shared.normalize import (
    _CITY_SPECIFIC_TYPES,
    PAYMENT_METHODS,
    PLATE_TYPES,
    clean_plate,
    is_real_plate,
    normalize_choice,
    normalize_city,
    normalize_plate_type,
    normalize_requested_by,
)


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
class PrefilledOrder:
    """An order pre-filled from a pedido or a declaration, with the notices
    for the person who completes it. `existing_orders` already carry its
    order number; `exempt_plates` are the declaration's plates, which
    create_order doesn't count as duplicates."""

    header: OrderHeader
    customer: DraftCustomer
    lines: list[PrefilledLine]
    notices: list[str]
    existing_orders: list[orders_repository.OrderSummary] = field(default_factory=list)
    declaration_id: int | None = None
    exempt_plates: list[str] = field(default_factory=list)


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


def draft_from_pedido(conn: psycopg.Connection[DictRow], pedido: ParsedPedido) -> PrefilledOrder:
    """The draft of a parsed pedido, with the orders already using its number.

    The fields no pedido prints (the receipt, the customer's type, document
    type, relation, email and address) stay None. City is stored per plate,
    so each line just carries its own, exactly as the file has it.
    """
    notices: list[str] = []
    if not pedido.order_number:
        notices.append("No se pudo leer el N° de orden de producción — complétalo antes de guardar.")
    if pedido.order_date is None:
        notices.append("No se pudo leer la fecha del pedido — complétala antes de guardar.")
    elif pedido.order_date.isoformat() > service.today_iso():
        notices.append(
            f"La fecha del archivo ({pedido.order_date.isoformat()}) es futura — corrígela antes de guardar."
        )
    if not pedido.requested_by:
        notices.append("No se pudo leer el cliente — complétalo antes de guardar.")

    # normalize_choice never invents a value: blank OR an unrecognized value
    # both come back None here, and both cases get the same notice -- the
    # person always picks it from the dropdown themselves rather than trust
    # a guess.
    payment_method = normalize_choice(pedido.payment_method, PAYMENT_METHODS)
    if not payment_method:
        notices.append("El archivo no indica la forma de pago — elígela antes de guardar.")

    no_type = [str(i) for i, line in enumerate(pedido.lines, start=1) if not line.plate_type]
    if no_type:
        notices.append(
            f"El archivo no marca el tipo de placa en la(s) línea(s) {', '.join(no_type)} — "
            "elígelo antes de guardar."
        )

    return PrefilledOrder(
        header=OrderHeader(
            order_date=pedido.order_date.isoformat() if pedido.order_date else None,
            order_number=pedido.order_number or None,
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
                quantity=line.quantity, city=line.city or None,
            )
            for line in pedido.lines
        ],
        notices=notices,
        existing_orders=service.orders_with_number(conn, pedido.order_number) if pedido.order_number else [],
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
    notices = ["Completa el N° de orden y elige la forma de pago."]

    customer = _declaration_customer(conn, declaration, cards)
    if customer is not None:
        requested_by = customer.name
        draft_customer = DraftCustomer(**{name: getattr(customer, name) or None for name in DRAFT_CUSTOMER_FIELDS})
    else:
        declarant = declaration.submitted_data.get("declarant") or {}
        requested_by = normalize_requested_by(str(declarant.get("name") or ""))
        draft_customer = DraftCustomer()
        notices.append(
            "No se encontró el cliente de esta declaración entre los clientes guardados: "
            "revisa el nombre y completa sus datos."
        )

    lines: list[PrefilledLine] = []
    unknown_type: list[str] = []
    city_specific: list[str] = []
    for number, card in enumerate(cards, start=1):
        plate_type = normalize_plate_type(card.vehicle_type)
        city = normalize_city(card.registered_in)
        if plate_type not in PLATE_TYPES:
            plate_type = None
            unknown_type.append(str(number))
        elif plate_type in _CITY_SPECIFIC_TYPES and not city:
            city_specific.append(str(number))
        lines.append(PrefilledLine(
            line_type="placa", plate_type=plate_type, plate_number=card.plate_number, plate_to=None,
            quantity=card.plate_quantity, city=city, reason=card.reason,
            vehicle_brand=card.vehicle_brand or None,
            unit_price=prices.get(plate_type) if plate_type else None,
        ))
    if unknown_type:
        notices.append(
            f"La tarjeta de propiedad de la(s) línea(s) {', '.join(unknown_type)} no tiene un tipo "
            "de placa reconocido — elígelo antes de guardar."
        )
    if city_specific:
        notices.append(
            f"Completa la ciudad de la(s) línea(s) {', '.join(city_specific)}: las placas de "
            "CARRO PARTICULAR y CARRO PÚBLICO son específicas de una ciudad."
        )
    return PrefilledOrder(
        header=OrderHeader(order_date=service.today_iso(), requested_by=requested_by or None),
        customer=draft_customer, lines=lines, notices=notices, declaration_id=declaration.id,
        exempt_plates=service.declaration_plates(cards),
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
