"""The request and response bodies of the JSON pricing API (app/pricing/api.py)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict


class PlateTypePriceOut(BaseModel):
    """One plate type's suggested price, in whole pesos. A type with no price
    yet ("sin tarifa") has unit_price, updated_at and updated_by all null."""

    plate_type: str
    unit_price: int | None
    updated_at: datetime | None
    updated_by: str | None


class PlateTypePriceList(BaseModel):
    items: list[PlateTypePriceOut]


class PlateTypePriceUpdate(BaseModel):
    """The new price, in whole pesos greater than zero."""

    model_config = ConfigDict(extra="forbid")

    unit_price: int


class PlateTypePricePath(BaseModel):
    plate_type: str
