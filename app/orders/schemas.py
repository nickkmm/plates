"""The request and response bodies of the JSON orders API (app/orders/api.py),
of the order drafts and plate lookups (app/orders/drafts_api.py) and of the
plates of the duplicates review (app/orders/plates_api.py)."""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.orders.review_cases import CaseDecision, CaseKind
from app.production.schemas import ProductionDeliveryOut, ProductionEventOut

LineType = Literal["placa", "rango", "reposicion", "anulada_orden", "muestra", "placa_anulada"]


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
    company: str | None
    cities: list[str]
    plate_count: int
    total: int
    payment_method: str | None
    production_status: str
    is_possible_duplicate: bool
    matched_plates: list[MatchedPlateOut]


class OrderCompanyOut(BaseModel):
    id: int
    name: str


class OrderCompanyList(BaseModel):
    items: list[OrderCompanyOut]


class OrderBillingOut(BaseModel):
    name: str
    document_type: str | None
    document_number: str | None


class OrderList(BaseModel):
    items: list[OrderSummaryOut]


class CityList(BaseModel):
    """The cities of the saved plates, most used first."""

    items: list[str]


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
    company: OrderCompanyOut | None
    billing: OrderBillingOut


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
    company_id: str | None = None


class OrderQuery(OrderExportQuery):
    """The list filters: the export's plus `limit`."""

    limit: str | None = None


class OrderPath(BaseModel):
    order_id: int


class OrderCustomerIn(BaseModel):
    """The customer fields of a new order. The document type and number are
    required by the save; the rest follow the per-type rule (fields that
    don't apply to the customer type are dropped)."""

    type: str | None = None
    document_type: str | None = None
    document_number: str | None = None
    document_relation: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    neighborhood: str | None = None
    municipality: str | None = None
    parent_customer_id: int | None = None


class OrderLineIn(BaseModel):
    """One plate line of a new order: `placa` (one plate), `rango` (desde
    `plate_number`, hasta `plate_to`), `reposicion`, `anulada_orden`,
    `muestra` or `placa_anulada`. A line with a blank `plate_type` is
    skipped; `unit_price` is in whole pesos."""

    line_type: LineType
    plate_type: str | None = None
    plate_number: str | None = None
    plate_to: str | None = None
    quantity: int = Field(default=1, ge=0)
    city: str | None = None
    reason: str | None = None
    vehicle_brand: str | None = None
    unit_price: int | None = Field(default=None, ge=0)


class OrderCreate(BaseModel):
    """A new point-of-sale order. `confirm_order_duplicate` saves it beside
    other orders with the same number, `confirm_duplicate` saves plates that
    already exist, and `replace` replaces every order under that number with
    this one. `declaration_id` is the approved declaration it attends."""

    order_date: date
    order_number: str | None = None
    requested_by: str
    receipt_type: str | None = None
    receipt_number: str | None = None
    payment_method: str | None = None
    tracking_number: str | None = None
    client_order_number: str | None = None
    delivery_date: date | None = None
    payment_date: date | None = None
    dispatched_by: str | None = None
    received_by: str | None = None
    notes: str | None = None
    customer: OrderCustomerIn
    lines: list[OrderLineIn]
    declaration_id: int | None = None
    customer_pedido_id: int | None = None
    confirm_order_duplicate: bool = False
    confirm_duplicate: bool = False
    confirm_new_customer: bool = False
    replace: bool = False


class OrderSettings(BaseModel):
    assigns_order_number: bool


class OrderLineUpdate(BaseModel):
    """One plate line of an edited order: `id` is the plate it edits, null or
    absent for a new one. A new line with a blank `plate_type` is skipped.
    `unit_price` is in whole pesos and only used by a new line (the current
    tariff when blank): an existing plate keeps its price unless its type
    changes."""

    id: int | None = None
    plate_type: str | None = None
    plate_number: str | None = None
    plate_to: str | None = None
    quantity: int = Field(default=1, ge=0)
    city: str | None = None
    reason: str | None = None
    vehicle_brand: str | None = None
    unit_price: int | None = Field(default=None, ge=0)
    is_plate_annulled: bool = False


class OrderUpdate(BaseModel):
    """A whole saved order as edited: an optional field left out is cleared,
    and a plate of the order missing from `lines` is deleted. `is_voided`
    applies to every plate."""

    order_date: date
    order_number: str
    requested_by: str
    is_voided: bool
    receipt_type: str | None = None
    receipt_number: str | None = None
    payment_method: str | None = None
    tracking_number: str | None = None
    client_order_number: str | None = None
    delivery_date: date | None = None
    payment_date: date | None = None
    dispatched_by: str | None = None
    received_by: str | None = None
    notes: str | None = None
    lines: list[OrderLineUpdate]


class ExistingOrderOut(BaseModel):
    """An order that already holds the number or the plate; `customer` is its
    requested_by."""

    id: int
    order_number: str
    order_date: date
    customer: str


class OrderNumberExistsDetail(BaseModel):
    code: str
    message: str
    orders: list[ExistingOrderOut]


class OrderNumberExistsResponse(BaseModel):
    """409 order_number_exists: the orders already carrying the number."""

    error: OrderNumberExistsDetail


class SameDocumentCustomerOut(BaseModel):
    id: int
    name: str
    company: OrderCompanyOut | None


class CustomerDocumentExistsDetail(BaseModel):
    code: str
    message: str
    customers: list[SameDocumentCustomerOut]


class CustomerDocumentExistsResponse(BaseModel):
    error: CustomerDocumentExistsDetail


class DuplicatePlateOut(BaseModel):
    """A plate that already exists (`orders` holding it) or repeats in the
    submission (`orders` empty)."""

    plate_number: str
    orders: list[ExistingOrderOut]


class DuplicatePlatesDetail(BaseModel):
    code: str
    message: str
    plates: list[DuplicatePlateOut]


class DuplicatePlatesResponse(BaseModel):
    """409 duplicate_plates: the plates that block the save."""

    error: DuplicatePlatesDetail


class PedidoUpload(BaseModel):
    """The multipart body of an uploaded pedido: the PDF or Excel (.xlsx),
    recognised by its content. Declared for the contract only: the views read
    the file by hand."""

    file: bytes


class OrderDraftRequest(BaseModel):
    declaration_id: int | None = None
    customer_pedido_id: int | None = None


class OrderDraftHeaderOut(BaseModel):
    """The order-level fields of OrderCreate, null when unknown."""

    order_date: date | None
    order_number: str | None
    requested_by: str | None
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


class OrderDraftCustomerOut(BaseModel):
    """The fields of OrderCustomerIn, null when unknown."""

    type: str | None
    document_type: str | None
    document_number: str | None
    document_relation: str | None
    phone: str | None
    email: str | None
    address: str | None
    neighborhood: str | None
    municipality: str | None


class OrderDraftLineOut(BaseModel):
    """The fields of OrderLineIn, null when unknown; `unit_price` in whole
    pesos."""

    line_type: LineType
    plate_type: str | None
    plate_number: str | None
    plate_to: str | None
    quantity: int
    city: str | None
    reason: str | None
    vehicle_brand: str | None
    unit_price: int | None


class OrderDraftNoticeOut(BaseModel):
    """What the person has to settle, in Spanish. `field` is a key of the
    save's field errors (`payment_method`, `lines.<i>.city`, i the 0-based
    index of the line), null when it is about no single field."""

    field: str | None
    message: str


class OrderDraftOut(BaseModel):
    """An order pre-filled from a pedido or a declaration, not saved. With
    the nulls filled in, the header's fields, `customer`, `lines` and
    `declaration_id` are an OrderCreate. `customer_id` is the stored customer
    the order is for, null when it isn't stored yet. `notices` say what to
    complete, `existing_orders` already carry the order number, and
    `exempt_plates` are the declaration's plates, which the save doesn't count
    as duplicates."""

    header: OrderDraftHeaderOut
    customer_id: int | None
    customer: OrderDraftCustomerOut
    lines: list[OrderDraftLineOut]
    notices: list[OrderDraftNoticeOut]
    existing_orders: list[ExistingOrderOut]
    declaration_id: int | None
    exempt_plates: list[str]
    customer_pedido_id: int | None


class DraftAttendedOrderOut(BaseModel):
    id: int
    order_number: str


class DeclarationUnusableDetail(BaseModel):
    code: str
    message: str
    attended_order: DraftAttendedOrderOut | None


class DeclarationUnusableResponse(BaseModel):
    """409 declaration_unusable: `attended_order` is the order that attended
    the declaration, null when it is refused for another reason."""

    error: DeclarationUnusableDetail


def declaration_unusable(message: str, attended_order: dict[str, Any] | None) -> DeclarationUnusableResponse:
    """The 409 body the draft and the save of an unusable declaration share."""
    return DeclarationUnusableResponse(error=DeclarationUnusableDetail(
        code="declaration_unusable", message=message,
        attended_order=DraftAttendedOrderOut(**attended_order) if attended_order else None,
    ))


class PlateOrderOut(ExistingOrderOut):
    """An order that holds the plate, with its production status."""

    production_status: str


class PlateLookupOut(BaseModel):
    """One plate of the pedido and the live orders that hold it ([] when none)."""

    plate_number: str
    orders: list[PlateOrderOut]


class PlateLookupList(BaseModel):
    items: list[PlateLookupOut]


class PlateQuery(BaseModel):
    """`possible_duplicate` must be `true`: a plain string, so the view
    answers a bad one."""

    possible_duplicate: str | None = None


class PlatePath(BaseModel):
    plate_id: int


class CollidingPlateOut(BaseModel):
    """A plate and the order that holds it."""

    id: int
    plate_type: str
    plate_number: str | None
    plate_to: str | None
    quantity: int
    city: str | None
    reason: str | None
    vehicle_brand: str | None
    is_voided: bool
    is_plate_annulled: bool
    is_batch_replacement: bool
    is_possible_duplicate: bool
    order: PlateOrderOut


class ReviewPlateOut(CollidingPlateOut):
    """A plate of the duplicates review. `collisions` are the other plates
    with exactly its number that are not voided, flagged or not ([] when
    none), by order date."""

    collisions: list[CollidingPlateOut]


class ReviewPlateList(BaseModel):
    items: list[ReviewPlateOut]


def _partial_update_schema(schema: dict[str, Any]) -> None:
    """At least one field, and no defaults: an omitted field is not a null one."""
    schema["minProperties"] = 1
    for field_schema in schema["properties"].values():
        field_schema.pop("default", None)


class PlateEdit(BaseModel):
    """A partial edit of a plate, with at least one field: an omitted one
    keeps its stored value, a null or blank `plate_number` clears it. It also
    clears the review flag. A null `plate_type`, `quantity` or `is_voided`
    is refused."""

    model_config = ConfigDict(strict=True, extra="forbid", json_schema_extra=_partial_update_schema)

    plate_type: str | None = None
    plate_number: str | None = None
    # Any value here: the service answers a bad one as a field error.
    quantity: Any = Field(default=None, json_schema_extra={"type": "integer", "minimum": 0, "maximum": 100_000})
    is_voided: bool | None = None


class PlateReviewMark(BaseModel):
    """The review flag alone: false marks the plate as reviewed (not a
    duplicate), true puts it back in the queue. Nothing else changes."""

    model_config = ConfigDict(strict=True, extra="forbid")

    is_possible_duplicate: bool


class CustomerPedidoUnusableDetail(BaseModel):
    code: str
    message: str
    attended_order: DraftAttendedOrderOut | None


class CustomerPedidoUnusableResponse(BaseModel):
    error: CustomerPedidoUnusableDetail


def customer_pedido_unusable(message: str, attended_order: dict[str, Any] | None) -> CustomerPedidoUnusableResponse:
    return CustomerPedidoUnusableResponse(error=CustomerPedidoUnusableDetail(
        code="customer_pedido_unusable", message=message,
        attended_order=DraftAttendedOrderOut(**attended_order) if attended_order else None,
    ))


class CasePlateOut(BaseModel):
    id: int
    plate_type: str
    plate_number: str | None
    plate_to: str | None
    quantity: int
    city: str | None
    is_voided: bool


class CaseOrderOut(BaseModel):
    id: int
    order_number: str
    order_date: date
    customer: str
    plates: list[CasePlateOut]


class CaseCustomerOut(BaseModel):
    id: int
    name: str
    type: str | None
    document_type: str | None
    document_number: str | None
    phone: str | None
    email: str | None
    municipality: str | None
    company: str | None
    order_count: int
    last_order_date: date | None


class ReviewCaseOut(BaseModel):
    key: str
    kind: CaseKind
    value: str
    fingerprint: str
    hint: str | None
    is_postponed: bool
    plate_id: int | None
    orders: list[CaseOrderOut]
    customers: list[CaseCustomerOut]


class ReviewCaseList(BaseModel):
    items: list[ReviewCaseOut]


class ReviewCaseDecision(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    key: str
    fingerprint: str
    decision: CaseDecision | None


class ReviewCaseCorrection(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", json_schema_extra=_partial_update_schema)

    key: str
    fingerprint: str
    target_id: int
    order_number: str | None = None
    city: str | None = None
    quantity: Any = Field(default=None, json_schema_extra={"type": "integer", "minimum": 1, "maximum": 100_000})
    phone: str | None = None
    document_number: str | None = None
