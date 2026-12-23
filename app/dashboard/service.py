"""What the home dashboard (*Inicio*) shows each user. No SQL and no Flask.

build_dashboard asks the services of the domains that own the data, and only
for the blocks and KPIs the user's permissions open: a block without its
permission is neither queried nor set, so the API leaves its key out. No
domain imports this package. Takes an open `conn` and only reads.
"""

from __future__ import annotations

from collections.abc import Collection
from datetime import UTC, date, datetime, timedelta

import psycopg
from psycopg.rows import DictRow

from app.cash_summary import service as cash_summary_service
from app.dashboard.schemas import (
    ActivityItemOut,
    AttentionItemOut,
    BlankStockOut,
    CashTodayOut,
    DashboardOut,
    KpisOut,
    OrdersTodayOut,
    OverdueDeliveriesOut,
    PlatesDayOut,
    PlatesToDeliverOut,
    ProductionCountsOut,
)
from app.declarations import service as declarations_service
from app.inventory import service as inventory_service
from app.orders import review_cases
from app.orders import service as orders_service
from app.orders.customer_pedidos import WaitingCustomerPedidos, waiting_customer_pedidos
from app.pricing import service as pricing_service
from app.production import service as production_service

RECORDS_VIEW = "records.view"
PRODUCTION_VIEW = "production.view"
CASH_SUMMARY_VIEW = "cash_summary.view"
DECLARATIONS_REVIEW = "declarations.review"
CUSTOMER_PEDIDOS_REVIEW = "customer_pedidos.review"
DUPLICATES_REVIEW = "duplicates.review"
INVENTORY_MANAGE = "inventory.manage"
PRICING_MANAGE = "pricing.manage"

ATTENTION_PERMISSIONS = frozenset({
    PRODUCTION_VIEW, DECLARATIONS_REVIEW, CUSTOMER_PEDIDOS_REVIEW, DUPLICATES_REVIEW, INVENTORY_MANAGE,
})
ACTIVITY_PERMISSIONS = frozenset({
    RECORDS_VIEW, PRODUCTION_VIEW, DECLARATIONS_REVIEW, CUSTOMER_PEDIDOS_REVIEW, PRICING_MANAGE,
})

PLATES_DAYS = 14
ACTIVITY_LIMIT = 10


def _kpis(
    conn: psycopg.Connection[DictRow], permissions: Collection[str], today: date, overdue: int | None,
) -> KpisOut | None:
    """The KPIs the user may see, or None when there is none."""
    kpis = KpisOut()
    if RECORDS_VIEW in permissions or PRODUCTION_VIEW in permissions:
        yesterday = today - timedelta(days=1)
        counts = production_service.count_orders_by_date(conn, (today, yesterday))
        kpis.orders_today = OrdersTodayOut(count=counts[today], difference=counts[today] - counts[yesterday])
        plates, orders = production_service.undelivered_plates(conn)
        kpis.plates_to_deliver = PlatesToDeliverOut(plates=plates, orders=orders)
    if overdue is not None:
        kpis.overdue_deliveries = OverdueDeliveriesOut(count=overdue)
    if CASH_SUMMARY_VIEW in permissions:
        summary = cash_summary_service.build_cash_summary(conn, desde=today, hasta=today)
        total = orders_service.pesos(summary.grand_total)
        assert total is not None, "pesos() is None only for None"
        kpis.cash_today = CashTodayOut(
            total=total, orders=cash_summary_service.order_count(conn, desde=today, hasta=today),
        )
    return kpis if kpis.model_fields_set else None


def _production(conn: psycopg.Connection[DictRow], today: date) -> ProductionCountsOut:
    counts = production_service.board_counts(conn, today)
    return ProductionCountsOut(
        pending=counts[production_service.STATUS_PENDING],
        in_progress=counts[production_service.STATUS_IN_PROGRESS],
        ready=counts[production_service.STATUS_READY],
        delivered_today=counts[production_service.STATUS_DELIVERED],
    )


def _attention(
    conn: psycopg.Connection[DictRow], permissions: Collection[str], overdue: int | None,
    stock: list[inventory_service.BlankStock] | None, waiting: WaitingCustomerPedidos | None,
) -> list[AttentionItemOut]:
    """One item per thing to attend to; nothing for a count of 0."""
    counted: list[tuple[str, int, str]] = []
    if overdue is not None:
        counted.append(("overdue_deliveries", overdue, "/production?overdue=true"))
    if DECLARATIONS_REVIEW in permissions:
        counted.append(("declarations_to_review", declarations_service.count_to_review(conn), "/declarations"))
    if waiting is not None:
        counted.append(("customer_pedidos_to_attend", waiting.count, "/customer-pedidos"))
    if DUPLICATES_REVIEW in permissions:
        counted.append(("possible_duplicates", orders_service.count_possible_duplicates(conn), "/orders/duplicates"))
        counted.append(("doubtful_data", review_cases.count_open_cases(conn), "/orders/duplicates"))
    items = [
        AttentionItemOut(kind=kind, count=count, href=href, category=None, available=None)
        for kind, count, href in counted if count > 0
    ]
    items.extend(
        AttentionItemOut(
            kind="low_blanks", count=None, href="/inventory", category=blank.category, available=blank.available,
        )
        for blank in stock or [] if blank.is_low
    )
    return items


def _item(actor: str | None, with_actor: str, alone: str, at: datetime, href: str) -> ActivityItemOut:
    """`at` is a stored timestamp (naive UTC): it goes out with its offset."""
    return ActivityItemOut(actor=actor, text=with_actor if actor else alone, at=at.replace(tzinfo=UTC), href=href)


def _order_items(conn: psycopg.Connection[DictRow]) -> list[ActivityItemOut]:
    return [
        _item(
            order.username, f"guardó el pedido {order.order_number}", f"Pedido {order.order_number} guardado",
            order.created_at, f"/orders?order={order.id}",
        )
        for order in orders_service.latest_created_orders(conn, ACTIVITY_LIMIT)
    ]


def _step_items(conn: psycopg.Connection[DictRow]) -> list[ActivityItemOut]:
    items = []
    for event in production_service.recent_events(conn, ACTIVITY_LIMIT):
        number, label = event.order_number, production_service.PRODUCTION_STATUS_LABELS[event.to_status]
        if production_service.event_type(event.from_status, event.to_status) == production_service.EVENT_ADVANCE:
            texts = f"pasó el pedido {number} a {label}", f"Pedido {number} pasó a {label}"
        else:
            texts = f"devolvió el pedido {number} a {label}", f"Pedido {number} volvió a {label}"
        items.append(_item(event.username, *texts, event.created_at, f"/production?order={event.order_id}"))
    return items


def _declaration_items(conn: psycopg.Connection[DictRow]) -> list[ActivityItemOut]:
    """Only the number: the declarant's personal data stays off the home page."""
    return [
        ActivityItemOut(
            actor=None, text=f"Declaración #{declaration.id} recibida",
            at=declaration.created_at.replace(tzinfo=UTC), href=f"/declarations?declaration={declaration.id}",
        )
        for declaration in declarations_service.latest_received(conn, ACTIVITY_LIMIT)
    ]


def _customer_pedido_items(waiting: WaitingCustomerPedidos) -> list[ActivityItemOut]:
    return [
        ActivityItemOut(
            actor=None, text=f"Pedido de cliente {pedido.number} recibido",
            at=pedido.submitted_at.replace(tzinfo=UTC), href=f"/customer-pedidos?pedido={pedido.id}",
        )
        for pedido in waiting.latest
    ]


def _price_items(conn: psycopg.Connection[DictRow]) -> list[ActivityItemOut]:
    """The latest change of each plate type, the only one that is stored."""
    return [
        _item(
            price.updated_by, f"cambió el precio de {price.plate_type}", f"Precio de {price.plate_type} cambiado",
            price.updated_at, "/prices",
        )
        for price in pricing_service.list_prices(conn) if price.updated_at is not None
    ]


def _activity(
    conn: psycopg.Connection[DictRow], permissions: Collection[str], waiting: WaitingCustomerPedidos | None,
) -> list[ActivityItemOut]:
    """The newest events of every source the user may see, newest first."""
    items: list[ActivityItemOut] = []
    if RECORDS_VIEW in permissions:
        items += _order_items(conn)
    if PRODUCTION_VIEW in permissions:
        items += _step_items(conn)
    if DECLARATIONS_REVIEW in permissions:
        items += _declaration_items(conn)
    if waiting is not None:
        items += _customer_pedido_items(waiting)
    if PRICING_MANAGE in permissions:
        items += _price_items(conn)
    return sorted(items, key=lambda item: item.at, reverse=True)[:ACTIVITY_LIMIT]


def build_dashboard(conn: psycopg.Connection[DictRow], permissions: Collection[str], today: date) -> DashboardOut:
    """The blocks `permissions` open, for `today` (a Colombia day). Only those
    are set on the result; the overdue count and the stock, each used by two
    blocks, are read once."""
    dashboard = DashboardOut()
    can_view_production = PRODUCTION_VIEW in permissions
    overdue = production_service.count_overdue_orders(conn, today) if can_view_production else None
    stock = inventory_service.blank_stock(conn) if INVENTORY_MANAGE in permissions else None
    waiting = (
        waiting_customer_pedidos(conn, limit=ACTIVITY_LIMIT) if CUSTOMER_PEDIDOS_REVIEW in permissions else None
    )

    kpis = _kpis(conn, permissions, today, overdue)
    if kpis is not None:
        dashboard.kpis = kpis
    if can_view_production:
        dashboard.production = _production(conn, today)
    if RECORDS_VIEW in permissions:
        dashboard.plates_by_day = [
            PlatesDayOut(date=day, count=count)
            for day, count in orders_service.plates_by_day(conn, today=today, days=PLATES_DAYS)
        ]
    if not ATTENTION_PERMISSIONS.isdisjoint(permissions):
        dashboard.attention = _attention(conn, permissions, overdue, stock, waiting)
    if stock is not None:
        dashboard.blanks = [
            BlankStockOut(category=blank.category, available=blank.available, threshold=blank.threshold)
            for blank in stock
        ]
    if not ACTIVITY_PERMISSIONS.isdisjoint(permissions):
        dashboard.activity = _activity(conn, permissions, waiting)
    return dashboard
