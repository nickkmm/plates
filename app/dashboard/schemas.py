"""The response body of the JSON dashboard API (app/dashboard/api.py).

A block or KPI the user may not see is left out of the JSON, never sent as
null: the optional fields below are declared as not nullable, and the route
dumps only the fields that were set.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, Field


def _drop_default(schema: dict[str, Any]) -> None:
    schema.pop("default", None)


def _omittable() -> Any:
    """A field that is absent when not set: optional, not nullable, in the contract."""
    return Field(default=None, json_schema_extra=_drop_default)


class OrdersTodayOut(BaseModel):
    """Orders dated today; `difference` is today's count minus yesterday's."""

    count: int
    difference: int


class PlatesToDeliverOut(BaseModel):
    """The plates of undelivered orders and how many orders they belong to."""

    plates: int
    orders: int


class OverdueDeliveriesOut(BaseModel):
    """Undelivered orders whose delivery date is before today."""

    count: int


class CashTodayOut(BaseModel):
    """Today's cash summary: its total in whole pesos and its orders."""

    total: int
    orders: int


class KpisOut(BaseModel):
    orders_today: OrdersTodayOut = _omittable()
    plates_to_deliver: PlatesToDeliverOut = _omittable()
    overdue_deliveries: OverdueDeliveriesOut = _omittable()
    cash_today: CashTodayOut = _omittable()


class ProductionCountsOut(BaseModel):
    """Orders in each board column; delivered ones only from today."""

    pending: int
    in_progress: int
    ready: int
    delivered_today: int


class PlatesDayOut(BaseModel):
    date: date
    count: int


class AttentionItemOut(BaseModel):
    """Something to attend to. `kind` is an open list: a client skips the ones
    it doesn't know. `category` and `available` are set only for low_blanks,
    whose `count` is null."""

    kind: str
    count: int | None
    href: str
    category: str | None
    available: int | None


class BlankStockOut(BaseModel):
    """One lámina category's stock (negative when Alistamientos are missing)
    and the threshold under which it is low."""

    category: str
    available: int
    threshold: int


class ActivityItemOut(BaseModel):
    """One event. `text` is Spanish: it continues the name of `actor` (a
    username), or stands alone when that is null. `at` carries its UTC offset."""

    actor: str | None
    text: str
    at: datetime
    href: str


class DashboardOut(BaseModel):
    """Each block is present only when the user holds its permission."""

    kpis: KpisOut = _omittable()
    production: ProductionCountsOut = _omittable()
    plates_by_day: list[PlatesDayOut] = _omittable()
    attention: list[AttentionItemOut] = _omittable()
    blanks: list[BlankStockOut] = _omittable()
    activity: list[ActivityItemOut] = _omittable()
