"""The request and response bodies of the JSON orders API (app/orders/api.py)."""

from __future__ import annotations

from datetime import date

from pydantic import BaseModel, ConfigDict, Field

from app.production.schemas import ProductionDeliveryOut, ProductionEventOut


class MatchedPlateOut(BaseModel):
    """A plate an exact `plate_number` lookup matched."""

    id: int
    plate_number: str
    plate_type: str
    quantity: int
    city: str | None


class OrderSummaryOut(BaseModel):
    """One order of the list. `plate_count` is the sum of every plate's
    quantity; `total` is in whole pesos, over the plates neither voided nor
    annulled, an unpriced plate left out. `matched_plates` holds the plates an
    exact `plate_number` lookup matched ([] without one)."""

    id: int
    order_number: str
    order_date: date
    customer: str
    cities: list[str]
    plate_count: int
    total: int
    payment_method: str | None
    production_status: str
    is_possible_duplicate: bool
    matched_plates: list[MatchedPlateOut]


class OrderList(BaseModel):
    items: list[OrderSummaryOut]


class OrderCustomerOut(BaseModel):
    id: int
    name: str | None
    type: str | None
    document_type: str | None
    document_number: str | None
    document_relation: str | None
    phone: str | None
    email: str | None
    address: str | None
    neighborhood: str | None
    municipality: str | None


class OrderPlateOut(BaseModel):
    """One plate of the order, voided ones included; `unit_price` in whole
    pesos (null when unpriced)."""

    id: int
    plate_type: str
    plate_number: str | None
    plate_to: str | None
    quantity: int
    city: str | None
    reason: str | None
    vehicle_brand: str | None
    unit_price: int | None
    is_voided: bool
    is_plate_annulled: bool
    is_batch_replacement: bool
    is_possible_duplicate: bool
    ownership_card_id: int | None
    card_transit_license: str | None


class OrderDeclarationOut(BaseModel):
    id: int
    status: str


class OrderOut(BaseModel):
    """One order: its point-of-sale header, its customer (null when it has
    none), every plate, its count and total (as in the list), its production
    status, status history and delivery (null unless delivered), and its
    linked declarations. `is_voided` is true when any plate is voided."""

    id: int
    order_number: str
    order_date: date
    requested_by: str
    receipt_type: str | None
    receipt_number: str | None
    payment_method: str | None
    tracking_number: str | None
    client_order_number: str | None
    delivery_date: date | None
    payment_date: date | None
    dispatched_by: str | None
    received_by: str | None
    notes: str | None
    is_voided: bool
    customer: OrderCustomerOut | None
    plates: list[OrderPlateOut]
    plate_count: int
    total: int
    production_status: str
    events: list[ProductionEventOut]
    delivery: ProductionDeliveryOut | None
    declarations: list[OrderDeclarationOut]


class OrderExportQuery(BaseModel):
    """The list and export filters, as plain strings (blank = absent); the
    service checks them. `from` and `to` are aliases: Python can't name a
    field `from`."""

    model_config = ConfigDict(populate_by_name=True)

    date_from: str | None = Field(default=None, alias="from")
    date_to: str | None = Field(default=None, alias="to")
    customer: str | None = None
    payment_method: str | None = None
    production_status: str | None = None
    q: str | None = None
    plate_number: str | None = None
    order_number: str | None = None


class OrderQuery(OrderExportQuery):
    """The list filters: the export's plus `limit`."""

    limit: str | None = None


class OrderPath(BaseModel):
    order_id: int
