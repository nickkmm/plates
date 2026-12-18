DECISION: ACCEPT
RISK: medium
SURFACES: ui, security
RESCOPED: yes

## Summary
- Accepted: a *Listos para entregar* section in the point of sale's summary column that lists the chosen customer's ready orders, with *Entregar* opening the existing `DeliveryPanel`.
- Both dependencies are already on `main`: `DeliveryPanel` (with its Deshacer toast) and `GET /api/production-orders` with `status` and `customer` filters.
- Small rescope: today's `customer` filter is a partial match on the name (`requested_by ILIKE %x%`), so "ANA" would also list "JUANA"'s orders. This PR adds an exact `customer_id` filter so the list shows only that customer's orders.
- No new business rules: delivery rules and permissions stay as the API already enforces them.

## Scope
Build:
- **API**: `GET /api/production-orders` takes an optional `customer_id` (integer) that keeps only the orders whose `production_orders.customer_id` equals it. It combines with the other filters, and a value that is not an integer gives a 400. The existing `customer` text filter and the `production.view` check stay as they are. Regenerate `openapi.json` and the typed client.
- **Point of sale (`/orders/new`)**: when the draft's customer is an existing customer (it has an id), a section *Listos para entregar* in the summary column lists that customer's orders in status `ready`, fetched with `status=ready&customer_id=<id>`. Each row shows the N.º de pedido and its plates (with `<Plate>`) and has an *Entregar* button that opens the shared `DeliveryPanel` for that order.
- The section shows only for users with `production.deliver`, through `<Can>`. If the customer is new or unsaved (no id), or has no ready orders, the section is hidden (no empty message). While it loads, show a compact skeleton. If it fails to load, show a one-line error with *Reintentar*, and the rest of the screen keeps working.
- After a delivery the row leaves the list, because the delivery invalidates the query. The panel's Deshacer toast brings it back.
- The section keeps its own state (TanStack Query plus a local open-panel id). It does not read or write the order being typed beyond the customer id, and `OrderDraftProvider` is untouched. Opening or closing the panel never changes the draft.
- Tests: pytest for the new filter (exact match, combined with `status`, invalid value). Vitest and Storybook states for the section (hidden, loading, error, one row, several rows, many plates). Playwright for acceptance criteria 1 and 2 of the issue.

Left out:
- Any change to delivery rules, the delivery panel's behaviour or the production board.
- Ready orders of a customer typed but not yet saved, or of orders without a `customer_id` (old rows the backfill could not link). Those are still delivered from the production board.

## Why
`DeliveryPanel` (`frontend/src/features/production/components/delivery-panel.tsx`) is exported from the production feature and already handles the signature, 409 and the Deshacer toast, so the point-of-sale side is a small, self-contained section beside `OrderSummaryPanel`. The one gap is the API: `search_production_orders` in `app/production/repository.py` matches `customer` as a substring of `requested_by`, while `production_orders.customer_id` (`docs/DATABASE.md`) gives the exact link the issue's `customer=<id>` expects. Risk is medium because it touches a shared API used by the board and a delivery flow, but there is no migration and no new business rule.
