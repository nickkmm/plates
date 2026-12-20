# Portal API for sent pedidos, tracking and returned pedidos

> Issue #176: Add the portal API for sent pedidos, tracking and returned pedidos

## Summary
- Adds the customer-side sent pedidos API under `/api/portal`: a list with `status` and `plate` filters, a detail view, and the edit and resend endpoints for returned pedidos.
- The state the customer sees (*Por revisar*, *Devuelto para corregir*, *Recibido · pedido <n.º>*, *En producción*, *Listo*, *Entregado*) comes from the pedido row plus the linked production order. The order data is read through a new `app/orders/service.py` function, never from `app/portal` SQL.
- *Entregado* shows only `received_by_name` and `delivered_at`. The document number, the signature and `delivered_by` are never exposed.
- Every query is scoped to the token's `customer_id`. Another customer's pedido or line, an open pedido, or an unknown id all answer the same 404, and tests prove it on every endpoint.
- The builder regenerates `openapi.json` and the frontend client and updates the portal docs. There is no UI and no staff side in this job.

## Context
- **Portal API today**: `app/portal/api.py` (blueprint `portal_api`, `/api/portal`). Every route is `@portal_required` (`app/shared/auth.py`), which passes `customer_id` from the token, and the user id comes from `current_user()` (`_user_id()`). The routes read bodies by hand: request models are registered only for the contract through `bp.components_schemas` and `_body(...)`, and a bad body answers `400 invalid_body`. `@bp.after_request _no_store` sets `Cache-Control: no-store`. Errors go through `error_response`, `field_error_response` and `http_error_response(404)` from `app/shared/api.py`. Routes already cover `/pedidos/open`, its `lines`, `import` and `submit`.
- **Portal rules**: `app/portal/service.py`
  - `pedido_state(status, production_order_id)` derives `open`/`submitted`/`returned`/`attended`.
  - `clean_line`, `PedidoValidationError`, `TooManyLinesError` and `_check_line_limit` (`LINE_LIMIT` 300 per `LINE_WINDOW` 1 h, counted by `repository.count_lines_added_since` over the pedidos *created by* a user) are shared with the open-pedido endpoints.
  - `_with_warnings` (duplicate warnings via `repository.find_plate_matches`), `EmptyPedidoError`, `MSG_PAYMENT_METHOD` and `normalize_choice(..., PAYMENT_METHODS)` are also already there.
  - The open-pedido functions (`_open_line_pedido`) already refuse any line that is not on the user's own open pedido.
- **Portal SQL**: `app/portal/repository.py` already has what this job needs.
  - `get_pedido` (visible: the customer's pedidos except other users' open ones) and `list_sent_pedidos(conn, *, customer_id)` (status <> open, `submitted_at DESC, id DESC`).
  - `list_lines`, `add_lines`, `update_line`, `delete_line` and `update_payment_method`. These allow writes on `open` **or** `returned` pedidos (`_EDITABLE`), so the service must also refuse open pedidos on the new endpoints.
  - `submit_pedido` (keeps an existing `number`, sets `submitted_by`/`submitted_at`) and `CustomerPedidoRecord` (has `return_note`, `returned_at`, `production_order_id`).
  - `return_pedido` and `attend_pedido` are staff actions that tests may use for setup. Portal endpoints must never call them.
- **Production data**:
  - `app/production/repository.py`: `PRODUCTION_STATUSES` = `pending`, `in_progress`, `ready`, `delivered`.
  - `app/production/service.py`: `order_delivery(conn, order_id, production_status)` returns `DeliveryInfo` (`received_by_name`, `received_by_document`, `delivered_at`, `delivered_by`, `has_signature`, `legacy`). The board labels are `PRODUCTION_STATUS_LABELS`.
  - `app/orders/service.py` already imports `production_service` and has `get_order_detail`, which is too heavy for a list (plates, events, declarations).
  - `app/orders/repository/orders.py` has `OrderListRow` (`order_number`, `production_status`) and `get_order_list_row`.
- **Dependency rule**: `app/portal/` imports only `app/orders/` and `app/shared/` (`docs/DOMAINS.md`, "app/portal/service.py"; CLAUDE.md). The production order data must therefore reach the portal through `app/orders/service.py`.
- **Plate normalization**: `app/shared/normalize.py::clean_plate` (uppercase, no whitespace).
- **Tests**: `tests/api/test_portal_pedidos_api.py` (fixture `people`: customer A with `ana` and `alberto`, customer B with `beto`; helpers `_login`, `_assert_error`, `XHR`, `api_post` from `tests/api/_helpers.py`). Staff-token 403 tests already exist there for the open endpoints, using `TEST_USERNAME`.
- **Contract**: `openapi.json` from `python -m app.openapi_export` (`tests/api/test_openapi.py`) and `frontend/src/lib/api/schema.d.ts` from `cd frontend && npm run gen:api`.
- **Docs**:
  - `docs/CUSTOMER_PORTAL.md`: "History and tracking", "API (sketch)", "Security".
  - `docs/WEB.md`: "Portal endpoints" (the intro paragraph says every endpoint acts "only on the open pedido", which will no longer be true).
  - `docs/DOMAINS.md`: the portal service, portal repository and orders service sections.
  - CLAUDE.md: the `app/portal/` bullet lists only the open-pedido endpoints.

## Requirements
1. **Orders service read for the portal.** Add one function to `app/orders/service.py`, for example `order_progress(conn, order_ids) -> dict[int, OrderProgress]`, returning per existing order id: `order_number`, `production_status` and, only when delivered, `received_by_name` and `delivered_at` taken from `production_service.order_delivery`. For a legacy delivery with no signed record, both are `None`.
   - It must not return the document number, the signature key, `delivered_by` or `has_signature`.
   - It reads a list of ids in one query, so the list endpoint does not run one heavy query per pedido. Put the SQL in `app/orders/repository/` and call `order_delivery` only for delivered orders.
   - `app/portal` must not import `app/production` or query `production_orders`/`order_deliveries`.
2. **Customer-facing state** (in `app/portal/service.py`, a pure mapping plus the service that calls requirement 1). Each pedido has a `state` object `{"code", "label", "order_number", "received_by_name", "delivered_at"}`:
   - `submitted` without order: `pending_review` / "Por revisar".
   - `returned`: `returned` / "Devuelto para corregir".
   - Order `pending`: `received` / "Recibido · pedido <order_number>".
   - `in_progress`: `in_production` / "En producción".
   - `ready`: `ready` / "Listo".
   - `delivered`: `delivered` / "Entregado".
   - `order_number` is set whenever an order is linked, and null otherwise. `received_by_name` and `delivered_at` are set only for `delivered`, and are null for a legacy delivery.
   - A pedido whose order was deleted (`production_order_id` NULL) is `pending_review` again (reuse `pedido_state`).
   - Export the codes as a constant tuple (for example `CUSTOMER_STATES`).
3. **`GET /api/portal/pedidos`** answers `200 {"items": [...]}`. It lists every non-open pedido of the token's customer, sent by any of its users, newest first (the order of `list_sent_pedidos`).
   - Item shape: `{"id", "number", "payment_method", "submitted_at", "returned_at", "return_note", "state"}`. `return_note` and `returned_at` are non-null only while the pedido is `returned`.
   - Query `status`: blank or absent means all. Otherwise it must be one of the codes in requirement 2, else `400 invalid_filter` with a Spanish message (for example "El estado del filtro no es válido. Elige uno de la lista.").
   - Query `plate`: blank means none. It is normalized with `clean_plate` and keeps pedidos with a line whose `plate_number` or `plate_to` equals it, so the first and last plate of a range match and the interior of a range does not. Filter in SQL in `app/portal/repository.py` (extend `list_sent_pedidos` with an optional `plate`, still `customer_id`-scoped).
   - Register the query model in `schemas.py` so the contract shows both parameters.
4. **`GET /api/portal/pedidos/{pedido_id}`** answers `200` with the item fields above plus `"lines": [PedidoLineOut]` (with warnings, in the order added).
   - `404 not_found` (`http_error_response(404)`) for an unknown id, another customer's pedido, or any open pedido, the caller's own included.
   - Use a `<int:pedido_id>` path, so `/pedidos/open` keeps routing to the existing view.
5. **Returned-pedido writes.** Each one loads the pedido with `repository.get_pedido` scoped by token `customer_id`. Not found or `status == open` answers 404. Any other status that is not `returned` (submitted or attended) answers `409 pedido_not_editable` with a Spanish message (for example "Este pedido ya no se puede cambiar: solo puedes corregir un pedido devuelto."). Any user of the customer may act.
   - `PATCH /api/portal/pedidos/{pedido_id}` with body `{"payment_method"}` (strict, `extra="forbid"`; a bad body answers `400 invalid_body`). A value outside `PAYMENT_METHODS` answers `400 invalid_fields` `{"payment_method": MSG_PAYMENT_METHOD}`. It stores the canonical value and answers `200` with the detail (requirement 4).
   - `POST /api/portal/pedidos/{pedido_id}/lines` (body `PedidoLineIn`) answers `201` with the `PedidoLineOut`. `PATCH /api/portal/pedidos/{pedido_id}/lines/{line_id}` answers `200`. `DELETE` answers `204`.
     - Validation is `clean_line` (`400 invalid_body` / `400 invalid_fields`), and the duplicate warnings are those of `_with_warnings`.
     - A `line_id` that is not on that pedido answers 404.
     - The POST enforces the line limit: `429 too_many_lines` when the lines already counted for the pedido's creator (`count_lines_added_since` with `user_id = pedido.created_by`) plus the new line pass `LINE_LIMIT`. Nothing is added then.
   - `POST /api/portal/pedidos/{pedido_id}/submit` takes no body. It moves the pedido back to `submitted` with the **same** `number`, through `repository.submit_pedido`.
     - It answers `409 empty_pedido` (`MSG_EMPTY_PEDIDO`) when the pedido has no lines.
     - Otherwise it answers `200` with the detail, whose state is now `pending_review`.
   - All these writes need `X-Requested-With` (the shared check answers `403 missing_requested_with`).
   - They never read or change the user's open pedido. The existing `/pedidos/open/...` endpoints keep refusing a returned pedido's lines (404).
6. **Errors common to every new endpoint**: `401 not_authenticated` without a token, `403 forbidden` for a staff token (`@portal_required`), `Cache-Control: no-store`.
7. **Layering**: routes stay thin (read input, call `service`, return a schema). New response and request models go in `app/portal/schemas.py` (for example `PedidoStateOut`, `PortalPedidoOut`, `PortalPedidoDetailOut`, `PortalPedidoListOut`, `PortalPedidosQuery`, `PedidoPaymentIn`, `PedidoPath`, `PedidoLineOfPedidoPath`). New service errors follow the existing exception style (for example `PedidoNotFoundError` and `PedidoNotEditableError`). `mypy` strictness in `pyproject.toml` already covers `app.portal.service` and `app.orders.service`, and new code must pass it.
8. **Contract**: regenerate and commit `openapi.json` (`python -m app.openapi_export`) and `frontend/src/lib/api/schema.d.ts` (`cd frontend && npm run gen:api`).
9. **Tests**: add a new module `tests/api/test_portal_sent_pedidos_api.py`, reusing the `people` fixture pattern and helpers of `test_portal_pedidos_api.py`. Set up the order and the delivery by inserting rows (or through `app/orders`/`app/production` services) and link them with `repository.attend_pedido`. Return pedidos with `repository.return_pedido`. It covers every acceptance criterion below that a test can check. Also add unit tests of the pure state mapping, in the same module or under `tests/core/`.
10. **Docs**:
    - `docs/WEB.md`, "Portal endpoints": fix the intro sentence and add one table row per new endpoint, with bodies, answers and error codes, plus the `state` object and its codes and labels.
    - `docs/CUSTOMER_PORTAL.md`: mark the customer sent and returned endpoints in "API (sketch)" as implemented, and add the customer-facing state codes and the exposed delivery fields to "History and tracking" or "Security".
    - `docs/DOMAINS.md`: the new portal service and repository functions, and the new `app/orders/service.py` function.
    - CLAUDE.md: the `app/portal/` bullet now also covers the sent and returned pedidos.

## Acceptance criteria
1. Sign in as `ana` (customer A) and have both of A's users send pedidos. `GET /api/portal/pedidos` answers 200 `{"items": [...]}` with every non-open pedido of customer A, the ones `alberto` sent included, newest `submitted_at` first. Neither user's open pedido is listed. Verify with a test in `tests/api/test_portal_sent_pedidos_api.py`.
2. For a pedido linked to an order in each production status (`pending`, `in_progress`, `ready`, `delivered`), the list and the detail show `state.code` `received`/`in_production`/`ready`/`delivered`, with labels "Recibido · pedido <order_number>", "En producción", "Listo" and "Entregado". A submitted pedido without an order shows `pending_review` "Por revisar". A returned one shows `returned` "Devuelto para corregir" with its `return_note`. Verify with a test.
3. A delivered order with an active `order_deliveries` row gives `state.received_by_name` and `state.delivered_at` with the stored values. The response JSON contains no `received_by_document`, `signature_key`, `has_signature` or `delivered_by` key, and not the stored document number string. Verify with a test that asserts on the raw response text.
4. After the linked order is deleted, the pedido's state is `pending_review` again. Verify with a test.
5. `GET /api/portal/pedidos?plate=<plate>` (also given lowercase with spaces) returns only pedidos with that plate as a line's `plate_number` or as a range's `plate_to`. A plate in the interior of a range does not match. Verify with a test.
6. `GET /api/portal/pedidos?status=returned` returns only returned pedidos. `?status=bogus` answers 400 `invalid_filter` with a Spanish message. Verify with a test.
7. `GET /api/portal/pedidos/{id}` returns the header, `state` and the lines with `warnings`. Verify with a test.
8. On a returned pedido, as a user of the same customer other than its creator:
   - `PATCH /api/portal/pedidos/{id}` changes the payment method (canonical value).
   - `POST`, `PATCH` and `DELETE` on `/lines` add, change and remove lines.
   - `POST .../submit` answers 200 with the same `number` as before and `state.code == "pending_review"`.
   - The user's own open pedido is unchanged throughout (`GET /api/portal/pedidos/open` is identical before and after).
   - Verify with a test.
9. On a submitted (or attended) pedido, the `PATCH`, lines `POST`/`PATCH`/`DELETE` and `submit` answer 409 `pedido_not_editable` and change nothing. Verify with a test.
10. Submitting a returned pedido with every line deleted answers 409 `empty_pedido`. A bad payment method answers 400 `invalid_fields`. A bad line body answers 400 `invalid_body`/`invalid_fields`. A lines POST past the line limit answers 429 `too_many_lines`. Verify with a test.
11. `beto` (customer B) gets the same 404 `not_found` for customer A's pedido on every new endpoint: the detail, the PATCH, the lines POST, PATCH and DELETE (with A's `line_id`) and the submit. Any user also gets 404 when targeting an open pedido's id (their own or a colleague's) through `/api/portal/pedidos/{id}...`, and when targeting a returned pedido's line through `/api/portal/pedidos/open/lines/{line_id}`. A's list never contains B's pedidos, including with the `plate` filter on a plate only B sent. Verify with tests.
12. Every new endpoint answers 401 without a token and 403 with a staff token. Every new write answers 403 `missing_requested_with` without the header. Responses carry `Cache-Control: no-store`. Verify with tests.
13. `rg -n "app.production|production_orders|order_deliveries" app/portal` finds no import of `app.production` and no SQL over those tables.
14. `openapi.json` contains the new paths `/api/portal/pedidos`, `/api/portal/pedidos/{pedido_id}`, `/api/portal/pedidos/{pedido_id}/lines`, `/api/portal/pedidos/{pedido_id}/lines/{line_id}` and `/api/portal/pedidos/{pedido_id}/submit`. Running `cd frontend && npm run gen:api:check` passes.
15. `docs/WEB.md` "Portal endpoints" has a row for each new endpoint. `docs/CUSTOMER_PORTAL.md`, `docs/DOMAINS.md` and CLAUDE.md mention the sent and returned pedido endpoints as implemented.

## Out of scope
- The staff side: `/api/customer-pedidos`, returning a pedido from an endpoint, *Crear pedido*, `customer_pedido_id` on `POST /api/orders`, and the `customer_pedidos.review` permission.
- Any front-end screen or component (only the generated `schema.d.ts` changes in `frontend/`).
- Invoices in the portal and notifications or emails on state changes.
- Schema changes and migrations. None are needed. Don't add `added_by` to lines or clear `return_note` on resubmit.
- Pagination of the list, an Excel import into a returned pedido, deleting a returned pedido, and production timeline events in the portal.
- Changing the existing `/pedidos/open/...` endpoints beyond what requirement 5 needs (they already refuse returned lines).

## Assumptions
- The state codes are `pending_review`, `returned`, `received`, `in_production`, `ready` and `delivered`. The labels are the ones in `docs/CUSTOMER_PORTAL.md`. The issue only asks for a stable English code plus a Spanish label, and these follow the doc.
- `?status=` filters by these customer-facing codes, not by the stored `status`, because intake says "one of the customer-facing states". The filter runs in Python after the state is derived, which is acceptable at portal volumes.
- The plate filter matches `plate_number` and `plate_to` exactly after `clean_plate`, not range interiors, because intake says "including the first and last plate of a range". This also matches `_plates()` in the duplicate check.
- List items carry no lines. The detail has them. This keeps the list light, and a future screen can ask for more.
- `return_note`/`returned_at` are shown only while the pedido is `returned`. After a resend the old note is stale and the stored columns stay untouched.
- On a returned pedido, the line limit counts against the pedido's creator (`created_by`). That is the only owner `count_lines_added_since` can attribute stored lines to, so lines added by a colleague still can't escape the limit.
- A legacy delivery (no signed record) shows *Entregado* with `received_by_name`/`delivered_at` null. That is what `order_delivery` reports.
- The "not editable" conflict uses a new code, `pedido_not_editable`. The issue only says 409, and a specific code lets the front end tell it apart from `empty_pedido`.
