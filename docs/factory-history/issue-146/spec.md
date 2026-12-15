# POST /api/orders through one create_order service function

> Issue #146: Add POST /api/orders with one order-creation function in the orders service

## Summary
- Move the whole `POST /ingest` save flow out of `app/orders/routes/ingest.py` into one `create_order(conn, draft, ...)` in `app/orders/service.py`. The flow covers the declaration check, the document rule, the header and line rules, the collision and duplicate checks, the customer, and `process_rows`/`replace_order`.
- The Jinja `POST /ingest` becomes a thin caller that keeps today's notices, buttons and sticky form. The new `POST /api/orders` (`orders.capture`) calls the same function and maps its outcomes to `201`/`400`/`409`.
- The declaration is linked to the id of the order this call inserted, not found again by number.
- Save-flow messages move from voseo to tú. Both doors log the same lines as today.
- New API tests port the `test_ingest.py` cases and add a parity test (same rows from both doors) and the same-number declaration-link test. `openapi.json`, the front-end client and the docs are regenerated or updated.

## Context
- **Today's flow.** It lives in `app/orders/routes/ingest.py`:
  - `ingest_post` runs these steps in order:
    1. Re-check the hidden `declaration_id` (`_parse_declaration_id`, `_check_declaration`, `_DeclarationCheck`).
    2. Check the customer document (`_missing_customer_document`). Its banner is "Completa el tipo y el número de documento del cliente antes de guardar." and it sets per-field `field_errors`.
    3. Build the rows (`_rows_from_form`). This step validates the header through `_validate_order_header` in `app/web/helpers.py`, requires the payment method, and applies the line-type rules for `placa`, `rango`, `reposicion`, `anulada_orden`, `muestra` and `placa_anulada`, with city, reason, vehicle brand and unit price per line. A line with a blank `plate_type` is skipped.
    4. "Agregá al menos una placa." when no rows remain.
    5. The `replace_order` branch, or: the order-number collision check (`orders_repository.find_orders_by_number`), then the plate duplicate check (`find_duplicate_plate_numbers` filtered by `_blocking_duplicates`, where the declaration's card plates are exempt unless typed twice), then `customers_repository.resolve_or_create_customer(..., **customer_fields_from_form(form))` and `process_rows`.
    6. `_mark_declaration_attended`, which looks the number up again and takes `max(id)`.
    7. The log lines `order created: user=%s order_number=%s plates=%d` and `order replaced: ...`.
  - `OrderDeliveredError` and any other exception become an `error` banner, and the form stays filled through `_sticky_header_from_form`/`_sticky_lines_from_form`.
  - `GET /ingest?declaration_id=` also uses `_check_declaration`.
- **Service.** `app/orders/service.py` has `process_rows`, `replace_order` and `find_duplicate_plate_numbers`, `Summary` and `OrderDeliveredError`, plus the read API helpers (`get_order_detail`, `pesos`).
  - `process_rows` and `replace_order` return only a `Summary`: the inserted order id from `orders_repository.insert_order` is not exposed.
  - `app/migrate.py` and `tests/core/test_ingestion.py` also call them.
  - The service already imports `customers_repository`, `production_service` and `declarations_service`.
  - `app/declarations/service.py` imports `app.orders.repository` (not the orders service), so adding a call from the orders service to declarations code creates no import cycle.
- **Shared header rules.** `app/web/helpers.py` has `_validate_order_header` (also used by `app/orders/routes/records.py`), `customer_fields_from_form` (applies `app.customers.service.apply_type_rules`) and `_padded`. A service must not import `app.web`.
- **Declaration SQL.** `app/declarations/repository.py` has `get_declaration`, `list_declaration_cards`, `set_declaration_production_order`, `requires_notarization`, `STATUS_APPROVED` and `STATUS_PENDING_REVIEW`.
- **Orders API.** `app/orders/api.py` (read-only today) has `CAPTURE_PERMISSION = "orders.capture"`, `get_order` (builds `OrderOut` from `service.get_order_detail`) and the `_no_store` after-request hook. The models are in `app/orders/schemas.py`.
- **Shared API helpers.** `app/shared/api.py` has `ErrorResponse`, `FieldErrorResponse` (`fields: dict[str, str]`), `error_response`, `field_error_response` (400 `invalid_fields`) and `http_error_response`, plus the `X-Requested-With` 403 check.
- **Write-endpoint pattern.** Follow `app/customers/api.py` `update_customer`: `request.get_json(silent=True)`, `model_validate` → 400 `invalid_body`, `openapi_extensions={"requestBody": ...}`, then the service exceptions mapped to responses.
- **Repository shapes.** `orders_repository.find_orders_by_number` returns `OrderSummary` rows (id, order_number, order_date, requested_by, ...). `find_orders_for_plate` (`app/orders/repository/plates.py`) returns dicts with `order_id`, `order_number`, `order_date`, `requested_by`, `plate_type`, `quantity` and `city`.
- **Tests.**
  - `tests/web/test_ingest.py` covers the Jinja flow, and some of its assertions quote today's voseo strings ("elegí la ciudad", "Agregá al menos una placa").
  - The API tests use `tests/api/conftest.py` (`client`), `tests/api/_helpers.py` (`api_post`, `api_login`, `XHR`) and `tests/api/test_orders_api.py` (the `admin` and `capture_only` fixtures, `_custom_role_user`, `_assert_error` from `tests/api/test_production_api.py`).
  - The declaration helpers are in `tests/web/test_ingest.py` (`_approved_declaration`, `_two_card_declaration`) and `tests/web/test_declarations.py` (`_approved`).
- **Docs.**
  - `docs/WEB.md`: the `POST /ingest` route row, the "Orders endpoints" section (which says "Read-only") and the copy rule at line ~386.
  - `docs/DOMAINS.md`: the orders domain paragraph.
  - `docs/FRONTEND.md` §"Copy" item 1: tú, never voseo.
  - `CLAUDE.md` describes `app/orders/api.py` as "the read-only orders JSON API".

## Requirements
1. **One service function.** `app/orders/service.py` gains:
   - `create_order(conn, draft, *, created_by, declaration_id=None, confirm_order_duplicate=False, confirm_duplicate=False, replace=False) -> CreatedOrder`, where `CreatedOrder` holds `order_id`, `order_number` and `summary` (the existing `Summary`).
   - An `OrderDraft` input type holding:
     - the point-of-sale header (`order_date`, `order_number`, `requested_by`, `receipt_type`, `receipt_number`, `payment_method`, `tracking_number`, `client_order_number`, `delivery_date`, `payment_date`, `dispatched_by`, `received_by`, `notes`);
     - the customer fields (`type`, `document_type`, `document_number`, `document_relation`, `phone`, `email`, `address`, `neighborhood`, `municipality`);
     - the lines (`line_type`, `plate_type`, `plate_number`, `plate_to`, `quantity`, `city`, `reason`, `vehicle_brand`, `unit_price`).

   It runs entirely on the caller's `conn` (one transaction) and never commits.
2. **Same checks, same order.** `create_order` performs today's `ingest_post` checks in this order, and the first failure stops the save with nothing written:
   1. Declaration (when `declaration_id` is given): it must exist, be approved, not be attended, and have the notarized copy when a card is a PÉRDIDA. This is today's `_check_declaration`, moved into the service, and `GET /ingest` imports it from there.
   2. Customer document type in `DOCUMENT_TYPES` and a non-blank document number. Both missing fields are reported together.
   3. Header (`_validate_order_header` rules), then payment method required, then each line's rules exactly as in `_rows_from_form`. That includes skipping lines with a blank `plate_type` and the `placa_anulada` type the form also sends.
   4. At least one line.
   5. With `replace`: `resolve_or_create_customer` then `replace_order`, with no collision or duplicate check, as today.
   6. Otherwise: the order-number collision check (unless `confirm_order_duplicate`), then the plate duplicate check with the declaration's plates exempt (`_blocking_duplicates` moved into the service; unless `confirm_duplicate`), then `resolve_or_create_customer` with the customer fields after `apply_type_rules`, then `process_rows`.
   7. The declaration link (requirement 4).
3. **Typed outcomes.** Each outcome is a distinct exception (or result) the callers map:
   - a field-validation error carrying `fields` (`{field: message}`; line errors keyed `lines.<i>.<field>`, where `i` is the 0-based index in the submitted lines; "no lines" keyed `lines`) and a banner message;
   - an order-number collision carrying the existing orders;
   - a plate-duplicates conflict carrying `{plate: [orders holding it]}` (from `find_orders_for_plate`);
   - a declaration-unusable error carrying the message and, when attended, the attending order's id and number;
   - `OrderDeliveredError` from `replace_order`.

   The plate-format `ValueError` from `validate_plate` becomes a field error on that line's `plate_number`/`plate_to`.
4. **Declaration linked by id.** After `process_rows`/`replace_order`, the declaration is re-read in the same transaction.
   - If it is attended meanwhile, raise so the whole save rolls back, as today.
   - Otherwise it is linked with `set_declaration_production_order` to the id `orders_repository.insert_order` returned in this call.
   - `process_rows`/`replace_order` must expose the id(s) they inserted (for example a new `order_ids` on `Summary`) without changing their existing signatures or behaviour for `app/migrate.py` and `tests/core/test_ingestion.py`.
   - `_mark_declaration_attended`'s number lookup is removed, and `find_orders_by_number` is no longer used for the link.
5. **No web imports in the service.** `_validate_order_header` moves out of `app/web/helpers.py` to the orders service and `app/orders/routes/records.py` imports it from there. The customer-field normalization (`normalize_choice` + `apply_type_rules`) is applied inside `create_order`. `app/web/helpers.customer_fields_from_form` may stay only if something else still uses it.
6. **Thin Jinja route.** `ingest_post` reads the form into an `OrderDraft` (the hidden `declaration_id` parsed as today, flags from `confirm_order_duplicate`, `confirm_duplicate`, `replace_order`), opens one `db.get_conn()`, calls `create_order`, and renders `ingest.html` with the same variables as today:
   - `summary`, `error`, `duplicates`, `order_duplicates`, `header`, `lines`, `declaration_id`, `attended_declaration_id`, `attended_order`, `field_errors`;
   - the same sticky header and lines after every refusal, the same buttons (confirm, *Reemplazar*), and the hidden `declaration_id` carried until the order is saved.

   Validation messages render without the old `Error: ` prefix. An unexpected exception still renders `Error: <exc>` and saves nothing.
7. **`POST /api/orders`** in `app/orders/api.py`:
   - `@permission_required("orders.capture")`, `Cache-Control: no-store` (the existing hook), `X-Requested-With` enforced by the shared check.
   - New models in `app/orders/schemas.py`:
     - `OrderCreate` holds the header fields (dates as `date`; `unit_price` per line as whole pesos `int | None`), `customer` (an object with the nine customer fields), `lines` (a list of line objects), `declaration_id: int | None`, and `confirm_order_duplicate`, `confirm_duplicate` and `replace` (bools, default false).
     - Error models: `OrderNumberExistsResponse` (`error` with `code`, `message`, `orders: [{id, order_number, order_date, customer}]`) and `DuplicatePlatesResponse` (`error` with `code`, `message`, `plates: [{plate_number, orders: [{id, order_number, order_date, customer}]}]`). Both are registered in the endpoint's `responses` so they appear in `openapi.json`.
   - A non-object or schema-invalid body → `400 invalid_body` (customers pattern).
   - Responses:
     - `201` with the created order in exactly the `GET /api/orders/{id}` `OrderOut` shape. Reuse one builder shared with `get_order`, not a copy.
     - `400 invalid_fields` via `field_error_response(fields)`.
     - `409 order_number_exists`.
     - `409 duplicate_plates`.
     - `409 declaration_unusable` with the declaration message. An unknown `declaration_id` is `400 invalid_fields` with `fields.declaration_id` "La declaración indicada no existe.".
     - `409 order_delivered` with the `OrderDeliveredError` message.
     - `401` and `403` as usual.
   - The API commits on success, as the other write endpoints do.
8. **Copy (tú, never voseo).** Every message `create_order` can return is in tú. At least these change:
   - "Elegí una forma de pago antes de guardar." → "Elige una forma de pago."
   - "Agregá al menos una placa." → "Agrega al menos una placa."
   - "Línea N: elegí la ciudad (… usá COLOMBIA)." → "Línea N: elige la ciudad (para las placas que no dependen de una ciudad usa COLOMBIA)."
   - "En 'Rango' tenés que indicar desde y hasta." → "En 'Rango' tienes que indicar desde y hasta."
   - "… Revisá ese campo." → "… Revisa ese campo."
   - "… Corregí la fecha." → "… Corrige la fecha."
   - The declaration messages "aprobala" → "apruébala" and "marcá la autenticación" → "marca la autenticación".

   The Jinja form shows the same reworded text. Update the existing assertions in `tests/web/test_ingest.py` that quote the old strings.
9. **Logs.** Both doors log exactly today's lines (`order created: user=<username> order_number=<n> plates=<count>` and `order replaced: ...`), with `plates` the number of lines built (today's `len(rows)`), through one shared code path.
10. **Contract and client.** Regenerate `openapi.json` (`python -m app.openapi_export`) and `frontend/src/lib/api/schema.d.ts` (`cd frontend && npm run gen:api`) and commit both.
11. **Tests** in a new `tests/api/test_orders_create_api.py` (or a new class in `tests/api/test_orders_api.py`), using the Flask test client and `api_post`:
    - **The ported cases:** simple order, `rango`, `reposicion`, `anulada_orden` (no city needed), `muestra` (defaults to MUESTRA), and the per-line city, reason, vehicle brand and unit price.
    - **Collisions and duplicates:** collision 409 then confirmed (a second order), duplicate plates 409 (in the DB and within the submission) then confirmed, replace fusing existing orders, and replace refused for a delivered order (409).
    - **Declarations:** a declaration-backed order with exempt plates and the declaration linked, already attended 409, pending or rejected 409, and an unknown `declaration_id` 400.
    - **Field errors:** missing payment method, no lines, missing document fields (both keys), a blank city (key `lines.<i>.city`), a bad plate format, a future date, and digits in `requested_by`. None of them writes anything.
    - **Access:** `401` without a token, `403` without `orders.capture`, and `403` without `X-Requested-With`.
    - **Log:** the API request emits the creation log line.
12. **Parity test.** The same input through Jinja `POST /ingest` and `POST /api/orders` (in separate clean states, or compared after normalizing ids and timestamps) yields identical `production_orders`, `plates`, `customers` and declaration rows. Compare every column except generated ids, `order_id` foreign keys and timestamps.
13. **Same-number link test.** With an existing order already holding number N, a declaration-backed `create_order` with `confirm_order_duplicate` links the declaration to the id of the order it created, not to the other one. Cover it for both the API and a direct service call.
14. **Docs.**
    - `docs/WEB.md`: add the `POST /api/orders` row and its error codes to "Orders endpoints", drop "Read-only" from that section's lead, and update the `POST /ingest` row: it calls `service.create_order`, the messages are reworded, and the link is by the created id.
    - `docs/DOMAINS.md`: the orders paragraph mentions `create_order`.
    - `CLAUDE.md`: the `app/orders/` line no longer says the orders JSON API is read-only, and mentions that `service.py` holds `create_order`.
    - The `app/orders/api.py` module docstring is updated to match.

## Acceptance criteria
1. `grep -n "def create_order" app/orders/service.py` finds the function with the signature in requirement 1. `grep -n "process_rows\|replace_order\|find_orders_by_number\|set_declaration_production_order" app/orders/routes/ingest.py` finds nothing.
2. `grep -rn "app.web" app/orders/service.py` finds nothing, and `grep -n "_validate_order_header" app/web/helpers.py` finds nothing.
3. As the admin user, `POST /api/orders` with `X-Requested-With` and a valid one-plate body answers `201`, and the body's keys equal `GET /api/orders/{id}`'s for the returned id. Test: `tests/api/` new create tests.
4. Posting the same body again answers `409` with `error.code == "order_number_exists"` and `error.orders[0]` having `id`, `order_number`, `order_date` and `customer`. With `confirm_order_duplicate: true` it answers `201` and two orders share the number.
5. A new order number with a plate that already exists answers `409 duplicate_plates` with `error.plates[0].plate_number` and its `orders`. With `confirm_duplicate: true` it answers `201`.
6. `replace: true` over two existing orders with that number leaves exactly one. Over an order with a delivery it answers `409 order_delivered` and the old order is still there.
7. A body without `payment_method` answers `400` `invalid_fields` with `fields.payment_method == "Elige una forma de pago."`. A body with no lines gives `fields.lines == "Agrega al menos una placa."`. A first line without a city gives a `fields["lines.0.city"]` message starting "Línea 1: elige la ciudad". In each case the `production_orders` count is unchanged.
8. A declaration-backed body (an approved declaration whose card plate already exists in another order) answers `201` without `confirm_duplicate`, and the declaration's `production_order_id` equals the returned id. Posting again with the same `declaration_id` answers `409 declaration_unusable` with a message containing "ya fue atendida por la orden".
9. The same-number test passes: the declaration links to the new order's id, not to the pre-existing order with the same number.
10. The parity test passes: the Jinja `POST /ingest` and `POST /api/orders` produce identical rows for the same input.
11. Without login → `401`. As a user without `orders.capture` → `403`. Without `X-Requested-With` → `403`.
12. `grep -rnE "Elegí una forma|Agregá al menos|elegí la ciudad|tenés que indicar|Revisá ese campo|Corregí la fecha|aprobala|marcá la autenticación" app/orders app/web/helpers.py` finds nothing. Posting the Jinja form without a payment method shows "Elige una forma de pago." on the page. Test: `tests/web/test_ingest.py`.
13. Every existing `tests/web/test_ingest.py` case still passes (strings updated only where requirement 8 rewords them), including the logging, sticky round-trip, declaration and document-required classes.
14. `openapi.json` contains `"post"` under `/api/orders` with `201`, `400` and `409` responses, and `cd frontend && npm run gen:api:check` passes.
15. `docs/WEB.md` "Orders endpoints" lists `POST /api/orders` with `order_number_exists`, `duplicate_plates`, `declaration_unusable`, `order_delivered` and `invalid_fields`. `CLAUDE.md` no longer calls the orders API read-only.

## Out of scope
- Siigo number assignment or transfer (phase 8). The order number is still typed.
- `PUT`/`DELETE /api/orders/{id}` and the `/records` edit flow, apart from importing the moved header validator.
- Any Next.js point-of-sale screen, and any change to `ingest.html` beyond what the reworded messages need.
- `POST /api/order-drafts` and `/ingest/pdf`. The voseo in the PDF and declaration prefill notices (`_form_from_pedido`, `_form_from_declaration`, `GET /ingest`) stays as it is.
- Changing `process_rows`/`replace_order` behaviour, the duplicate rules, the price snapshot, or adding a unique constraint on `order_number`.
- Schema migrations.
- Changing `factory/checks.sh` or `factory/config.json`.

## Assumptions
- **First failure wins.** A `400` reports the first failing check only (the document check reports both fields together), not every error at once. This keeps "same checks, same order" and one code path for both doors.
- **Unknown declaration is a `400`.** An unknown `declaration_id` is `400 invalid_fields` on `declaration_id`, not `404`: a 404 on `POST /api/orders` would read as a missing endpoint. Pending, rejected, attended and missing-notarization declarations share one `409 declaration_unusable` code with today's (reworded) message.
- **`201` body.** It is exactly `OrderOut`, without the save `Summary`, as the issue says "as `GET /api/orders/{id}`". The duplicate flags are already visible per plate.
- **Delivered order.** A delivered order refused by *Reemplazar* gets the code `order_delivered`. Intake fixed the status (409); the code name is mine.
- **Body types.** Dates are `date` and `unit_price` is whole pesos (`int`), so a malformed value is `400 invalid_body` from the schema, matching the read API's types.
- **Line handling.** Lines with a blank `plate_type` are skipped in the API as in the form, for parity. Line error keys use the 0-based index in the submitted list, while the message keeps today's 1-based "Línea N" count.
- **No `Error: ` prefix.** The Jinja banner drops it on validation messages: a small copy improvement within the rewording scope. Unexpected errors keep it.
- **Declarations SQL.** The declaration check moves into the orders service using `app/declarations/repository` as `ingest.py` does today. No new declarations-service wrapper is required, to keep the change small.
- **No design workflow.** The 21st.dev design workflow and page pattern were skipped: no screen or component is added or redesigned, and only message text in `ingest.html` output changes.
