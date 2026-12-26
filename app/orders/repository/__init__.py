"""SQL for the orders domain, one module per table.

    orders.py -- production_orders reads/writes, the shared order-summary
                 row shape (OrderSummary) and the orders API list
                 (list_orders, OrderListRow, where its totals rule lives).
    plates.py -- plates reads/writes (plus distinct_cities, by symmetry with
                 orders.distinct_requested_by).

relink_plates, which recomputes plates.ownership_card_id when an order's
customer or a customer's type changes, lives in
app/customers/repository/ownership_cards.py so the dependency only points
app.orders -> app.customers.

See app/shared/db.py for the connection pool and the transaction contract
every function here follows (it receives an open `conn` and never commits or
rolls back itself). Every public name is re-exported below, explicitly (not
`import *`), so callers write `orders_repository.insert_order(conn, ...)`.
"""

from __future__ import annotations

from app.orders.repository.order_number_counter import (
    advance_order_number_counter,
    create_order_number_counter,
    distinct_order_numbers,
    last_order_number,
    take_next_order_number,
)
from app.orders.repository.orders import (
    CreatedOrderRow,
    OrderListRow,
    OrderStatusRow,
    OrderSummary,
    delete_order,
    distinct_requested_by,
    find_orders_by_number,
    get_order_list_row,
    insert_order,
    latest_created_orders,
    list_orders,
    order_detail,
    order_statuses,
    recent_orders,
    search_orders_by_number,
    update_order,
)
from app.orders.repository.plates import (
    MatchedPlate,
    cash_summary_buckets,
    cash_summary_order_count,
    colliding_plates,
    count_possible_duplicates,
    delete_plate,
    distinct_cities,
    existing_plate_numbers,
    find_orders_for_plate,
    insert_plate,
    last_fabrication_date,
    lock_plate,
    plates_registered_by_day,
    plates_with_number,
    review_row,
    review_rows,
    search_plates_by_number,
    set_possible_duplicate,
    unpriced_plates,
    update_plate,
    update_plate_full,
)

__all__ = [
    "CreatedOrderRow",
    "MatchedPlate",
    "OrderListRow",
    "OrderStatusRow",
    "OrderSummary",
    "advance_order_number_counter",
    "cash_summary_buckets",
    "cash_summary_order_count",
    "colliding_plates",
    "count_possible_duplicates",
    "create_order_number_counter",
    "delete_order",
    "delete_plate",
    "distinct_cities",
    "distinct_order_numbers",
    "distinct_requested_by",
    "existing_plate_numbers",
    "find_orders_by_number",
    "find_orders_for_plate",
    "get_order_list_row",
    "insert_order",
    "insert_plate",
    "last_fabrication_date",
    "last_order_number",
    "latest_created_orders",
    "list_orders",
    "lock_plate",
    "order_detail",
    "order_statuses",
    "plates_registered_by_day",
    "plates_with_number",
    "recent_orders",
    "review_row",
    "review_rows",
    "search_orders_by_number",
    "search_plates_by_number",
    "set_possible_duplicate",
    "take_next_order_number",
    "unpriced_plates",
    "update_order",
    "update_plate",
    "update_plate_full",
]
