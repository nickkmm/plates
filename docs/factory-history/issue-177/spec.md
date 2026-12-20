# Staff API for customer pedidos and turning one into an order

> Issue #177: Add the staff API for customer pedidos and turn them into orders

## Summary

- New staff endpoints under `/api/customer-pedidos` (list by tab with counts, detail with checks, estimated value and audit, return with a note), permission `customer_pedidos.review`.
- `POST /api/order-drafts` accepts `{"customer_pedido_id": n}`; `POST /api/orders` accepts `customer_pedido_id` and attends the pedido in the same transaction (one pedido → exactly one order, `409` on a second try).
- `orders` reaches the portal only through a small interface it owns, which `app/main.py` wires to the portal, so the package boundaries hold.
- No migration and no screens; contract, typed client and docs regenerated or updated.

## Context

- Tables `customer_pedidos` / `customer_pedido_lines` (migration `0022`, `docs/DATABASE.md` "customer_pedidos"): every column this needs exists (`submitted_by/at`, `returned_by/at`, `return_note`, `attended_by/at`, `production_order_id` UNIQUE). The permission `customer_pedidos.review` exists (`app/auth/permissions.py`), seeded for `admin` and `point_of_sale`.
- `app/portal/repository.py` already has the staff writes `return_pedido` and `attend_pedido` (guarded by `status = 'submitted' AND production_order_id IS NULL`, returning False when nothing changed). `app/portal/service.py` has `pedido_state` / `check_transition` (states `open`, `submitted`, `returned`, `attended`), `customer_state` (the portal's "Recibido · pedido {order_number}") and the line model (`ParsedLine` shape).
- Customer-side portal routes live in `app/portal/api.py` (`@portal_required`, `url_prefix="/api/portal"`), registered in `app/main.py`.
- Boundaries, enforced by `tests/test_import_boundaries.py`: `portal` imports only `orders` and `shared`; only `main` imports `portal`. So `app/orders` cannot import `app/portal`, and `portal` cannot import `customers`, `pricing` or `auth`.
- The declaration flow is the pattern to mirror: `POST /api/order-drafts` with `{"declaration_id"}` (`app/orders/drafts_api.py` → `app/orders/drafts.py` `draft_from_declaration`, which fills the customer from `customers` and `unit_price` from `pricing_repository.current_prices`), and `POST /api/orders` with `declaration_id` (`app/orders/api.py` `create_order` → `app/orders/service.py` `create_order`, which checks the declaration first and links it after the insert, all on one connection committed by the route; `DeclarationUnusableError` → `409` `DeclarationUnusableResponse` with `attended_order`).
- Staff checks to reuse: `app/orders/drafts.py` `lookup_plates` (live orders holding each plate, through `orders_repository.find_orders_for_plate`), `app/shared/normalize.py` `validate_plate` / `is_real_plate` / `clean_plate` (format).
- API conventions: `flask-openapi3` `APIBlueprint`, Pydantic schemas, `{"items": [...]}`, errors `{"error": {"code", "message"}}` via `app/shared/api.py` `error_response`, `@permission_required` from `app/shared/auth.py` (refuses portal tokens with `403 portal_user`), CSRF header on writes. Tests in `tests/api/` with the helpers in `tests/api/_helpers.py`; portal fixtures in `tests/api/test_portal_pedidos_api.py` and `test_portal_sent_pedidos_api.py`.

## Requirements

1. **Seam owned by orders.** In `app/orders` define a small interface (a `Protocol`) for "a customer pedido the point of sale can attend", with: reading what a draft needs (customer id, pedido number, payment method, lines as `ParsedLine`) or raising not-found / not-attendable, and attending it (`conn, pedido_id, order_id, user_id`) or raising not-attendable. `app/orders` exposes a function to register the implementation; `app/main.py` registers the portal's. `app/orders` never imports `app/portal`; `tests/test_import_boundaries.py` keeps passing unchanged.
2. **Draft from a customer pedido.** `app/orders/drafts.py` gains `draft_from_customer_pedido` that builds a `PrefilledOrder` like `draft_from_declaration`: the stored customer (by id, every field the customer record has), payment method, the lines with `unit_price` from the current tariff, the order date today, and notices for what staff must still fill (at least the order number). `PrefilledOrder` and `OrderDraftOut` carry `customer_pedido_id` (null otherwise), like `declaration_id`.
3. **`POST /api/order-drafts`** accepts `{"customer_pedido_id": n}` (exactly one of `declaration_id` / `customer_pedido_id`, else `400 invalid_body`). Unknown or open pedido → `404`; a pedido not to attend (returned, or already attended) → `409` with a Spanish message and, when attended, the order that attended it (same shape as `DeclarationUnusableResponse`, or a sibling schema). Permission as today (`orders.capture`).
4. **`POST /api/orders`** accepts optional `customer_pedido_id` in `OrderCreate`. With it: `declaration_id` and `replace: true` are refused with `400`; the pedido is checked first (unknown/open → `400` field error on `customer_pedido_id`, like `declaration_id`; not submitted or already attended → `409`, nothing written); after the insert, in the same transaction, the pedido is attended (`production_order_id`, `attended_at`, `attended_by` = the signed-in user). If attending fails because someone attended it meanwhile (`attend_pedido` returns False or a `UniqueViolation`), the whole request answers `409` and no order is left behind.
5. **Staff domain code in `app/portal`.** A staff blueprint (separate from the `@portal_required` one, e.g. `app/portal/staff_api.py`, `url_prefix="/api/customer-pedidos"`), registered in `app/main.py`; every route `@permission_required("customer_pedidos.review")`. Staff service functions in `app/portal/service.py` (or a sibling module) and SQL in `app/portal/repository.py`; the staff queries never filter by a customer from the request and never show open pedidos.
6. **`GET /api/customer-pedidos?status=to_attend|returned|attended`** (default `to_attend`; any other value → `400`): `{"items": [...], "counts": {"to_attend": n, "returned": n, "attended": n}}`. Each item: id, number, customer (id and name), payment method, line count, submitted_at, and per tab returned_at/return_note or attended_at/order number. `to_attend` = submitted without an order, oldest sent first; `returned` and `attended` newest first.
7. **`GET /api/customer-pedidos/{id}`**: customer (id, name, document), header (number, payment method, state), the lines each with `checks` (the live orders already holding each plate of the line, from orders' `lookup_plates` or an orders service function over the same data; a format warning in Spanish when `validate_plate` rejects the plate for its type) and `estimated_value` (tariff × quantity, null when the type has no tariff), the pedido's `estimated_total` plus a flag when some line has no tariff, and the audit: submitted, returned (with the note) and attended (with the order id and number), each with when and the username of who did it. Unknown or open pedido → `404`. Customer name, document and tariffs come through `app/orders` (requirement 2's draft or an orders service function), not by portal importing `customers` or `pricing`.
8. **`PATCH /api/customer-pedidos/{id}`** `{"status": "returned", "return_note": "..."}`: any other status, missing or blank note (after trimming), or a note over 1000 characters → `400` with a Spanish message; unknown or open → `404`; returned already or attended → `409`; otherwise `return_pedido` with the signed-in user, `200` with the detail of requirement 7. Uses `check_transition`.
9. **Messages**: every new error code is an English identifier and every message Spanish, tú, saying what happened and what to do (`docs/WEB.md` copy rules).
10. **Contract**: regenerate `openapi.json` (`python -m app.openapi_export`) and the typed client (`cd frontend && npm run gen:api`), and commit both.
11. **Docs**: `docs/WEB.md` (the new endpoints, the `customer_pedido_id` field on order drafts and orders), `docs/CUSTOMER_PORTAL.md` ("API (sketch)" marks the staff endpoints implemented; "INGSE side" stays true), the module docstring list in `app/main.py`, and `docs/DOMAINS.md` when it lists the portal or orders files. No new Markdown file.
12. **Tests** in `tests/api/` (a new `test_customer_pedidos_api.py`, plus additions to the order-draft and order-create tests): every new endpoint with success, `400`, `401` without a token, `403` without the permission and with a portal token, `404`, `409` where it applies.

## Acceptance criteria

1. `GET /api/customer-pedidos` with each `status` returns only that tab's pedidos and the three counts; an open pedido never appears; `?status=foo` → `400`. (API test.)
2. `GET /api/customer-pedidos/{id}` returns customer, header, lines with the plate already held by another order flagged with that order, a malformed plate flagged, `estimated_value` from a tariff set in the test and null for a type without one, and the audit usernames. Unknown and open ids → `404`. (API test.)
3. `PATCH` without a note or with a blank one → `400`; with a note → `200`, the pedido is `returned` with `returned_by` the staff user and the note; a second `PATCH` → `409`; the portal API then shows it as "Devuelto para corregir". (API test.)
4. `POST /api/order-drafts` `{"customer_pedido_id"}` returns the lines, the customer and the payment method of the pedido, `unit_price` from the tariff, and `customer_pedido_id`; returned or attended pedido → `409`; unknown → `404`. (API test.)
5. `POST /api/orders` with `customer_pedido_id` → `201`; the pedido has `production_order_id` = the new order, `attended_by` = the user; the staff list shows it under `attended`; the portal API (`GET /api/portal/pedidos/{id}` as the customer) shows the state label "Recibido · pedido <order number>". (API test.)
6. A second `POST /api/orders` with the same `customer_pedido_id` → `409` and no second order exists; `customer_pedido_id` with `declaration_id` or `replace: true` → `400`; a returned pedido → `409`. (API test.)
7. Every new endpoint answers `401` without a token, `403` for a staff user without `customer_pedidos.review` and `403 portal_user` for a portal user; a write without `X-Requested-With` → `403`. (API test.)
8. `tests/test_import_boundaries.py` passes unchanged and `app/orders` has no import of `app.portal`. (`rg "app.portal" app/orders` finds nothing.)
9. `openapi.json` and the generated client match the code (`tests/api/test_openapi.py`, `npm run gen:api:check`).
10. `docs/WEB.md` and `docs/CUSTOMER_PORTAL.md` describe the new endpoints and fields. (File content.)

## Out of scope

- The staff screens, the sidebar badge and the point-of-sale prefill on the front end (next tasks).
- Notifications to the customer.
- Any migration or schema change.
- Partial acceptance or splitting a pedido into several orders.

## Assumptions

- The draft leaves the order number for staff to type, with a notice: the portal number (`P-0001`) is the pedido's, not INGSE's order number, and the order number is what "Recibido · pedido <n.º>" shows the customer.
- `orders.capture` stays the permission of `POST /api/order-drafts` and `POST /api/orders` with a pedido: they are point-of-sale actions; `customer_pedidos.review` guards the review endpoints.
- The interface in requirement 1 (registered by `main`) is how `orders` reaches the portal: it keeps "only `main` imports `portal`" without moving order creation out of `orders`.
- The audit usernames come from a read-only `LEFT JOIN users` in `app/portal/repository.py`: `portal` cannot import `auth`, and a username is display data only.
- Estimated value = current tariff × quantity per line, null without a tariff, like `unit_price` in `draft_from_declaration`; it is an estimate shown to staff, never stored.
- A 1000-character limit on the return note: long enough for a list of fixes, and it bounds the stored text.
- Deleting the order later makes the pedido `to_attend` again (`ON DELETE SET NULL`), as documented; nothing new is needed for that.
