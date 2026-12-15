"""The query and response bodies of the JSON cash summary API (app/cash_summary/api.py).

`from` is a Python keyword, so the models name it `from_` and use the alias
`from` on the wire and in the contract.
"""

from __future__ import annotations

from datetime import date

from pydantic import BaseModel, ConfigDict, Field


class CashSummaryQuery(BaseModel):
    """The range as YYYY-MM-DD; a blank or missing end is today in Bogota."""

    model_config = ConfigDict(populate_by_name=True)

    from_: str | None = Field(default=None, alias="from")
    to: str | None = None


class CashSummaryRowOut(BaseModel):
    """One (order_date, payment_method) bucket; `total` is whole pesos."""

    payment_method: str
    plate_count: int
    quantity: int
    total: int


class CashSummaryDayOut(BaseModel):
    order_date: date
    subtotal: int
    rows: list[CashSummaryRowOut]


class PaymentMethodTotalOut(BaseModel):
    payment_method: str
    total: int


class MissingPriceOrderOut(BaseModel):
    id: int
    order_number: str


class MissingPriceOut(BaseModel):
    """The plates with no unit_price, left out of every total, and their orders."""

    plate_count: int
    orders: list[MissingPriceOrderOut]


class CashSummaryOut(BaseModel):
    """The cash summary of [from, to]; every money value is whole pesos."""

    model_config = ConfigDict(populate_by_name=True)

    from_: date = Field(alias="from")
    to: date
    total: int
    totals_by_payment_method: list[PaymentMethodTotalOut]
    days: list[CashSummaryDayOut]
    missing_price: MissingPriceOut
