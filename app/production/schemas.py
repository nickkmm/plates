"""The request and response bodies of the JSON production orders API (app/production/api.py)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class ProductionPlateSummary(BaseModel):
    plate_number: str | None
    plate_type: str


class ProductionOrderSummary(BaseModel):
    """One order on the board: `plates` holds its non-voided plates."""

    id: int
    order_number: str
    customer: str
    plates: list[ProductionPlateSummary]
    delivery_date: date | None
    has_declaration: bool
    status: str
    status_changed_at: datetime | None


class ProductionOrderList(BaseModel):
    items: list[ProductionOrderSummary]


class ProductionPlateOut(BaseModel):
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


class ProductionEventOut(BaseModel):
    """One status change: `type` is "advance" or "undo"."""

    type: str
    from_status: str
    to_status: str
    username: str | None
    created_at: datetime


class ProductionOrderOut(BaseModel):
    """One order with every plate (voided ones included), its status history
    oldest first and its linked declarations. No prices, payment or receipt."""

    id: int
    order_number: str
    order_date: date
    customer: str
    delivery_date: date | None
    client_order_number: str | None
    tracking_number: str | None
    notes: str | None
    status: str
    status_changed_at: datetime | None
    plates: list[ProductionPlateOut]
    events: list[ProductionEventOut]
    declaration_ids: list[int]


class ProductionEventCreate(BaseModel):
    """One step forward ("advance") or back ("undo") from the status the
    person saw (`expected_status`)."""

    # strict: a number is not a status; forbid: a typo like "tipo" is not a no-op
    model_config = ConfigDict(strict=True, extra="forbid")

    type: Literal["advance", "undo"]
    expected_status: str


class StatusConflictDetail(BaseModel):
    code: str
    message: str
    current_status: str


class StatusConflictResponse(BaseModel):
    """409 status_changed: the step can't be made from the order's status now."""

    error: StatusConflictDetail


class ProductionOrderQuery(BaseModel):
    status: str | None = None
    customer: str | None = None
    delivery_from: str | None = None
    delivery_to: str | None = None
    q: str | None = None
    delivered_since: str | None = None


class ProductionOrderPath(BaseModel):
    order_id: int
