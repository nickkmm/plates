"""The request and response bodies of the JSON inventory API (app/inventory/api.py)."""

from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class InventoryMaterialOut(BaseModel):
    """One material's stock. available = prepared - consumed, negative when
    Alistamientos are missing; wasted counts annulled plates, which are part
    of consumed."""

    category: str
    prepared: int
    consumed: int
    available: int
    wasted: int


class BlankPreparationOut(BaseModel):
    """One Alistamiento (a `blank_preparations` row)."""

    id: int
    prep_date: date | None
    category: str
    quantity: int
    prepared_by: str | None
    created_at: datetime


class InventoryOut(BaseModel):
    """The stock of each material, the ORNAMENTAL plates made, the categories
    an Alistamiento may take and the newest Alistamientos."""

    items: list[InventoryMaterialOut]
    ornamental_count: int
    categories: list[str]
    recent_blank_preparations: list[BlankPreparationOut]


class BlankPreparationCreate(BaseModel):
    """A new Alistamiento: a quantity of one material, with an optional
    YYYY-MM-DD date and who prepared it."""

    model_config = ConfigDict(extra="forbid")

    category: str
    quantity: int
    prep_date: date | None = None
    prepared_by: str | None = None
