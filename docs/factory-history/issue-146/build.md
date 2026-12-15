STATUS: READY

# Build: POST /api/orders through one create_order service function

## Summary
- `app/orders/service.create_order` is now the one point-of-sale save flow (declaration, document, header and line rules, collision and duplicate checks, customer, `process_rows`/`replace_order`, declaration link), with typed exceptions for every refusal.
- The Jinja `POST /ingest` is a thin caller of it; the new `POST /api/orders` (`orders.capture`) calls the same function and answers 201/400/409.
- The declaration is linked to the id the call inserted (`Summary.order_ids`), not found again by number.
- Save-flow messages are in tú; `openapi.json`, the front-end client and the docs are regenerated or updated.

## Changes
- `app/orders/service.py`: `Summary.order_ids` (filled by `process_rows`/`replace_order`, signatures unchanged); `OrderDraft`, `DraftCustomer`, `DraftLine`, `CreatedOrder`; `create_order`; `check_declaration`/`DeclarationCheck` (moved from ingest.py), `_validate_order_header` (moved from app/web/helpers.py), `customer_fields` (normalize_choice + apply_type_rules), `_build_rows` (the old `_rows_from_form` rules, line errors keyed `lines.<i>.<field>`), `_blocking_duplicates`, `_link_declaration`; exceptions `OrderValidationError`, `OrderNumberExistsError`, `DuplicatePlatesError`, `DeclarationUnusableError`, `DeclarationNotFoundError`; `log_created_order` (the shared log line).
- `app/orders/routes/ingest.py`: `ingest_post` reads the form into an `OrderDraft` (`_draft_from_form`), calls `create_order` in one `db.get_conn()` and maps each exception to today's template variables; `GET /ingest` uses `service.check_declaration`.
- `app/orders/api.py`: `POST /api/orders`, `_order_out` shared by `GET /api/orders/{id}` and the 201; request body and 409 bodies registered in the contract.
- `app/orders/schemas.py`: `OrderCreate`, `OrderCustomerIn`, `OrderLineIn`, `ExistingOrderOut`, `OrderNumberExistsResponse`, `DuplicatePlatesResponse` (and their details).
- `app/orders/routes/records.py`: imports `_validate_order_header` from the service. `app/web/helpers.py`: `_validate_order_header` and `customer_fields_from_form` removed (no other user).
- Comment-only path updates: `app/customers/service.py`, `app/declarations/routes.py`, `app/shared/models.py`, `app/web/templates/ingest.html`, `tests/core/test_models.py`.
- Tests: new `tests/api/test_orders_create_api.py` (create, conflicts, declarations, field errors, access, log, parity, same-number link, and the customer-field rules moved from `tests/web/test_helpers.py`); `tests/api/test_openapi.py` knows the new operation; `tests/web/test_ingest.py` strings reworded; `tests/web/test_ingest_pdf.py` patches `app.orders.service.process_rows`.
- `openapi.json`, `frontend/src/lib/api/schema.d.ts` regenerated.
- Docs: `docs/WEB.md` (POST /api/orders row and error codes, "Read-only" dropped, POST /ingest row), `docs/DOMAINS.md` (create_order), `CLAUDE.md` (orders API no longer read-only, create_order), `docs/DATABASE.md` and `docs/SIIGO_INTEGRATION.md` (stale references).

## Acceptance criteria
1. [x] `grep -n "def create_order" app/orders/service.py` → line 800, signature as in requirement 1. `grep -n "process_rows\|replace_order\|find_orders_by_number\|set_declaration_production_order" app/orders/routes/ingest.py` finds only `request.form.get("replace_order")`: the name of the *Reemplazar* form field, which `ingest.html` sends and the spec keeps unchanged; no call to any of these functions remains.
2. [x] `grep -rn "app.web" app/orders/service.py` and `grep -n "_validate_order_header" app/web/helpers.py` find nothing.
3. [x] `TestCreate::test_one_plate_answers_the_get_shape`: 201, keys == `DETAIL_KEYS`, body equals the GET.
4. [x] `TestConflicts::test_an_order_number_already_used_then_confirmed`: 409 `order_number_exists` with `orders[0]` = {id, order_number, order_date, customer}; confirmed → 201, two orders share the number.
5. [x] `TestConflicts::test_a_plate_already_saved_then_confirmed` (and `test_a_plate_repeated_in_the_submission`): 409 `duplicate_plates` with `plates[0].plate_number` and `orders`; confirmed → 201.
6. [x] `test_replace_fuses_every_order_with_the_number` leaves one order; `test_replace_is_refused_over_a_delivered_order` → 409 `order_delivered`, old order kept, no customer created.
7. [x] `TestFieldErrors::test_refused_with_its_field` (payment_method "Elige una forma de pago.", lines "Agrega al menos una placa.", both document keys, requested_by, future date, rango) and `test_a_line_without_a_city` (`lines.0.city` starts "Línea 1: elige la ciudad"); production_orders count stays 0.
8. [x] `TestDeclarations::test_the_declaration_plates_are_exempt_and_it_is_linked` (201 without confirm_duplicate, production_order_id == returned id) and `test_an_attended_declaration_is_refused` (409 `declaration_unusable`, "ya fue atendida por la orden").
9. [x] `test_the_link_is_the_new_order_not_another_with_the_same_number` (API) and `test_the_service_links_the_new_order_not_another_with_the_same_number` (direct service call).
10. [x] `TestParity::test_ingest_and_the_api_save_the_same_rows`: the same declaration-backed order (all header and customer fields, three lines) through /ingest and the API, each from the same savepoint, gives identical production_orders, plates, customers and declarations rows (ids, order foreign keys and timestamps left out).
11. [x] `TestAccess`: 401 `not_authenticated`, 403 `forbidden` without orders.capture, 403 `missing_requested_with`.
12. [x] The voseo grep over `app/orders app/web/helpers.py` finds nothing; `TestIngestPaymentMethodRequired` asserts "Elige una forma de pago." on the page.
13. [x] `tests/web/test_ingest.py` passes in full; changed assertions: the reworded strings, and the digits-in-requested_by case now checks "Revisa ese campo" (the `Error: ` prefix was dropped per requirement 6).
14. [x] `openapi.json` has `post` under `/api/orders` with 201, 400, 401, 403, 409 (`tests/api/test_openapi.py::test_order_creation_has_its_body_and_answers`); `npm run gen:api:check` → "schema.d.ts matches openapi.json".
15. [x] `docs/WEB.md` "Orders endpoints" lists POST /api/orders with all five codes; CLAUDE.md no longer calls the orders API read-only.

## Validation
- `factory/bin/gate 057 --quick tests/api/test_orders_create_api.py tests/api/test_orders_api.py tests/api/test_openapi.py tests/web/test_ingest.py tests/web/test_ingest_pdf.py tests/web/test_records.py tests/web/test_helpers.py tests/web/test_declarations.py tests/core/test_ingestion.py tests/core/test_models.py tests/core/test_customers_service.py -n 6`: ruff and mypy pass; every test passed except the two openapi contract tests, which were then updated and pass (`--quick tests/api/test_openapi.py`: PASS).
- `ruff check` on the changed test files: pass.
- `npm run gen:api`, `npm run gen:api:check`, `npm run typecheck` in `frontend/`: pass.
- No UI screen was added or redesigned (only message text), so the design workflow was skipped, as the spec says.

## Log
### Round 1
- Resumed an earlier session's uncommitted work (service, ingest route, API endpoint and schemas already drafted) and verified it against the spec.
- Updated the one ingest test that matched the old `Error: ` prefix, wrote `tests/api/test_orders_create_api.py` (including the parity and same-number tests), moved the customer-field tests out of `tests/web/test_helpers.py`, taught `tests/api/test_openapi.py` the new operation and its oneOf 409.
- Regenerated `openapi.json` and `schema.d.ts`, updated the docs and CLAUDE.md, committed in three commits, pushed and opened draft PR #254.
