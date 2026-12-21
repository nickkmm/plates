DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: no

## Summary

- Staff API for customer pedidos: list by tab with counts, detail with checks and estimated value, return with a note.
- `POST /api/order-drafts` builds a point-of-sale draft from a customer pedido.
- `POST /api/orders` with `customer_pedido_id` attends the pedido in the same transaction; a second attempt is `409`.
- No screens; high risk because it writes orders and links them to pedidos under concurrency.

## Scope

Build, under the permission `customer_pedidos.review` (staff tokens only; portal tokens get `403 portal_user` as on every staff endpoint):

- `GET /api/customer-pedidos?status=to_attend|returned|attended`: `{"items": [...]}` with the customer, number, sent date, line count, plus the counts of all three tabs for the sidebar badge. Open pedidos never appear. *To attend* = submitted with no order, *returned* = returned, *attended* = submitted with an order.
- `GET /api/customer-pedidos/{id}`: customer, header (number, payment method, state), lines, each with the staff checks (plate already held by another production order, through the orders service; plate format) and the value estimated from the tariff (pricing service), plus the audit: who and when sent, returned (with the note) and attended (with the order). `404` for unknown ids and open pedidos.
- `PATCH /api/customer-pedidos/{id}` `{"status": "returned", "return_note": "..."}`: note required and not blank (`400`); only a submitted, not attended pedido (`409` otherwise); records `returned_by/at`.
- `POST /api/order-drafts` `{"customer_pedido_id": n}`: the same draft shape the pedido PDF upload and declarations give (lines, customer, payment method), carrying the pedido id; `409` when the pedido is not to attend.
- `POST /api/orders` accepts `customer_pedido_id`: in the same transaction as `create_order`, sets `production_order_id`, `attended_at/by`; `409` when the pedido is already attended or not submitted, and nothing is created. The link must be race-safe (the `UPDATE ... WHERE production_order_id IS NULL` already in `app/portal/repository.py` plus the `UNIQUE` column). One pedido → exactly one order.
- Regenerate `openapi.json` and the typed client; API tests for every endpoint (success, `400`, `401`, `403`, `404`, `409`) and a test that the portal API then shows the pedido as received with its order number; update `docs/WEB.md` and `docs/CUSTOMER_PORTAL.md` ("API (sketch)" marks the staff endpoints implemented).

The package boundaries hold: `portal` may import only `orders` and `shared`, and only `main` imports `portal`, so the spec must decide where the staff endpoints live and how `POST /api/orders` reaches the pedido without `orders` importing `portal`. No migration is needed: migration `0022` already has every column.

Left out: the staff screens and the sidebar badge (next tasks), and any notification to the customer.

## Why

The tables, the permission and the repository writes for returning and attending (`return_pedido` / attend update guarded by `status = submitted AND production_order_id IS NULL` in `app/portal/repository.py`) already exist, and `app/orders/drafts_api.py` and `app/orders/service.py` already carry `declaration_id` the same way, so this is a well-defined API slice that mirrors the declarations flow. `docs/CUSTOMER_PORTAL.md` settles every business rule (who reviews, return-only, one pedido → one order). Risk is high because it changes order creation, the path into production.
