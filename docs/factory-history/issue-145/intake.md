DECISION: ACCEPT
RISK: medium
SURFACES: security
RESCOPED: yes

## Summary
- Accepted the read-only orders API: `GET /api/orders` (filters and exact lookups), `GET /api/orders/{id}` and `GET /api/orders/export.xlsx`.
- It follows the same pattern as the APIs already in place (`app/production/api.py`, `app/pricing/api.py`), so it fits in one PR.
- Left out the optional cash summary refactor. The cash summary API task will do it.
- Medium risk: read-only, but it adds new filtered SQL built from query parameters and permission checks on order and money data.

## Scope
Build a read-only orders JSON API in `app/orders/` as an `APIBlueprint`, following the conventions in docs/MIGRATION_PLAN.md, "API design (resources)":

- `GET /api/orders`, permission `records.view`. Optional filters, combinable: `from`/`to` (order date, inclusive), `customer`, `payment_method`, `production_status`, `q` (partial plate or order number, matched the same way as today's `/records` search: `search_plates_by_number` and `search_orders_by_number`). Each item has id, order number, date, customer, plates count, total, payment method, production status and a possible-duplicate flag, computed the same way as `/records` (`_orders_table.html`, `recent_orders`). With no filters, the list keeps today's order (order date, newest first) and has a bounded default size, as `/records` does today. The spec writer picks the cap and says how a caller asks for more.
- Exact lookups on the same endpoint: `plate_number=` and `order_number=` (exact match, not partial). These also accept `orders.capture` as well as `records.view`, so the point of sale can call them. With `plate_number=`, each item says which plate matched.
- Invalid filter values (a bad date, an unknown payment method or production status) return `400` with the standard Spanish error body.
- `GET /api/orders/{id}`, permission `records.view`. It returns every order header field (the point-of-sale sticky header fields), the customer, all plates with their columns and flags (`is_voided`, `is_plate_annulled`, `is_batch_replacement`, `is_possible_duplicate`, unit price), totals by today's rule (voided and annulled plates excluded), production status and events, the delivery block, and the linked declaration if there is one. Unknown id returns `404`. Data from other domains (production, declarations, customers) is read through those domains' service, not by querying their tables.
- `GET /api/orders/export.xlsx`, permission `records.view`. It takes the same filters as the list and returns one row per order with the list columns, Spanish headers, built with openpyxl. The file is named `pedidos_<from>_<to>.xlsx`. The spec writer decides the name when a date bound is missing.
- Regenerate `openapi.json` and the frontend client. API tests in `tests/api/` cover every filter, `q` by plate and by order number, the exact plate lookup with the matched plate, the detail totals excluding voided/annulled plates, the export headers and columns, `401`, `403` (including `orders.capture` allowed on exact lookups only) and `404`.

Left out: all writes (the next task), every screen, and moving the cash summary onto the orders service (optional in the issue; the cash summary API task requires it, so it belongs there). The existing `/records` Jinja pages stay unchanged.

## Why
The issue is a planned slice of the migration (#111) with clear acceptance criteria. It mirrors `app/production/api.py` and the other domain APIs already built. The queries it needs mostly exist in `app/orders/repository/orders.py` (`recent_orders`, `search_orders_by_number`, `find_orders_by_number`, `order_detail`) and `plates.py` (`search_plates_by_number`, `find_orders_for_plate`). Only the date, customer, payment and status filters and the export are new. The cash summary refactor is optional and is owned by another task, so I left it out to keep this PR small.

## Questions
None.
