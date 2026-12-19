"""The request and response bodies of the portal JSON API (app/portal/api.py)."""

from __future__ import annotations

from datetime import datetime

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
