"""The request and response bodies of the portal JSON API (app/portal/api.py)."""

from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class PedidoLineIn(BaseModel):
    """One line of the open pedido, whole (a PATCH replaces every field).
    Declared for the contract and validated by hand."""

    # strict: "2" is not a quantity; forbid: an unknown key is not a no-op
    model_config = ConfigDict(strict=True, extra="forbid")

    line_type: str  # "placa" or "rango", checked by the service
    plate_type: str
    plate_number: str
    plate_to: str | None
    quantity: int
    city: str | None


class PedidoLinePhotosOut(BaseModel):
    front: str | None
    back: str | None


class PedidoLinePhotoIn(BaseModel):
    file: bytes


class PedidoLineOut(BaseModel):
    id: int
    line_type: str
    plate_type: str
    plate_number: str | None
    plate_to: str | None
    quantity: int
    city: str | None
    added_at: datetime
    # Plates the customer already sent, or repeated in this pedido; never block a save.
    warnings: list[str]
    photos: PedidoLinePhotosOut


class OpenPedidoOut(BaseModel):
    """The user's open pedido; id and updated_at are null when there is none."""

    id: int | None
    lines: list[PedidoLineOut]
    updated_at: datetime | None


class PedidoSubmit(BaseModel):
    """Declared for the contract and validated by hand."""

    model_config = ConfigDict(strict=True, extra="forbid")

    payment_method: str


class SentPedidoOut(BaseModel):
    id: int
    number: str
    status: str
    payment_method: str
    submitted_at: datetime
    lines: list[PedidoLineOut]


class PedidoImport(BaseModel):
    """The multipart body of an imported pedido: the Excel (.xlsx). Declared
    for the contract only: the view reads the file by hand."""

    file: bytes


class PedidoLinePath(BaseModel):
    line_id: int


class PedidoLineOfPedidoPath(BaseModel):
    pedido_id: int
    line_id: int


class PedidoLinePhotoPath(PedidoLinePath):
    side: str


class PedidoLinePhotoOfPedidoPath(PedidoLineOfPedidoPath):
    side: str


class PedidoPath(BaseModel):
    pedido_id: int


class PortalPedidosQuery(BaseModel):
    """The sent pedidos filters, as plain strings (blank = absent); the
    service checks them."""

    status: str | None = None  # one PedidoStateOut code
    plate: str | None = None


class PedidoPaymentIn(BaseModel):
    """The new payment method of a returned pedido. Declared for the contract
    and validated by hand."""

    model_config = ConfigDict(strict=True, extra="forbid")

    payment_method: str


class PedidoStateOut(BaseModel):
    """What the customer sees of a sent pedido: `code` is pending_review,
    returned, received, in_production, ready or delivered, `label` its
    Spanish text. `order_number` is set once an order is linked;
    `received_by_name` and `delivered_at` only for a signed delivery."""

    code: str
    label: str
    order_number: str | None
    received_by_name: str | None
    delivered_at: datetime | None


class PortalPedidoOut(BaseModel):
    """A sent pedido; `returned_at` and `return_note` are set only while
    it is returned."""

    id: int
    number: str
    payment_method: str
    submitted_at: datetime
    returned_at: datetime | None
    return_note: str | None
    state: PedidoStateOut


class PortalPedidoDetailOut(PortalPedidoOut):
    lines: list[PedidoLineOut]


class PortalCityListOut(BaseModel):
    items: list[str]


class PortalPedidoListOut(BaseModel):
    items: list[PortalPedidoOut]


class StaffPedidosQuery(BaseModel):
    status: str | None = None


class StaffPedidoCustomerOut(BaseModel):
    id: int
    name: str
    document_type: str | None
    document_number: str | None


class StaffPedidoOrderOut(BaseModel):
    id: int
    order_number: str | None


class StaffAuditEventOut(BaseModel):
    at: datetime
    by: str | None


class StaffPedidoItemOut(BaseModel):
    id: int
    number: str
    state: str
    customer: StaffPedidoCustomerOut | None
    payment_method: str | None
    line_count: int
    submitted_at: datetime
    returned_at: datetime | None
    return_note: str | None
    attended_at: datetime | None
    order: StaffPedidoOrderOut | None


class StaffPedidoCountsOut(BaseModel):
    to_attend: int
    returned: int
    attended: int


class StaffPedidoListOut(BaseModel):
    items: list[StaffPedidoItemOut]
    counts: StaffPedidoCountsOut


class StaffPlateOrderOut(BaseModel):
    id: int
    order_number: str
    order_date: date
    customer: str
    production_status: str


class StaffPedidoLineOut(BaseModel):
    id: int
    line_type: str
    plate_type: str
    plate_number: str | None
    plate_to: str | None
    quantity: int
    city: str | None
    unit_price: int | None
    estimated_value: int | None
    other_orders: list[StaffPlateOrderOut]
    format_warnings: list[str]
    photos: PedidoLinePhotosOut


class StaffPedidoAuditOut(BaseModel):
    submitted: StaffAuditEventOut
    returned: StaffAuditEventOut | None
    attended: StaffAuditEventOut | None


class StaffPedidoDetailOut(StaffPedidoItemOut):
    lines: list[StaffPedidoLineOut]
    estimated_total: int
    missing_tariff: bool
    audit: StaffPedidoAuditOut


class StaffPedidoUpdateIn(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    status: str
    return_note: str
