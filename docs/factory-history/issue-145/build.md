STATUS: READY

# Build: Orders read API: list, detail and Excel export

## Summary
- Adds a read-only `/api/orders` JSON API: a filtered list, one order's detail, and an Excel export of the list.
- The totals rule (live plates only, unpriced plates skipped, whole pesos rounded half up) is in one SQL query, `orders_repository.list_orders` / `get_order_list_row`. `/records` and `/ingest` are unchanged.
- The delivery block is now in `production_service.order_delivery`, and `PRODUCTION_STATUS_LABELS` moved to `app/production/service.py`. Both APIs and the Jinja pages answer as before.
- Round 2: the Excel export writes every text cell as a literal string, so a value starting with `=` is never a formula. This fixes the security review's formula-injection finding.
- The contract (`openapi.json`, `schema.d.ts`) is regenerated and the docs are updated. Draft PR: https://github.com/nickkmm/plates/pull/249

## Changes
- `app/orders/api.py` (new): `APIBlueprint("orders_api", url_prefix="/api/orders")` with `GET ""`, `GET /export.xlsx` and `GET /<int:order_id>`, plus an `after_request` that sets `Cache-Control: no-store`. A user without `records.view` gets 403 on the list unless `plate_number`/`order_number` is non-blank. `InvalidFilterError` becomes `400 invalid_filter`. The xlsx response is documented like `_SIGNATURE_FILE`.
- `app/orders/schemas.py` (new): `OrderQuery`/`OrderExportQuery`, whose `from`/`to` are Pydantic aliases (`date_from`/`date_to`). Also `OrderList`, `OrderSummaryOut`, `MatchedPlateOut`, `OrderOut`, `OrderCustomerOut`, `OrderPlateOut`, `OrderDeclarationOut` and `OrderPath`. The detail reuses `ProductionEventOut` and `ProductionDeliveryOut`.
- `app/orders/service.py` (round 2): `_workbook` sets `data_type = "s"` on the text columns (`_EXPORT_TEXT_COLUMNS`: Orden, Cliente, Ciudad, Forma de pago, Estado de producción, Posible duplicado). The docs/WEB.md export row says so too.
- `app/orders/service.py`: `InvalidFilterError` and the Spanish messages. `search_orders` parses the filters (`normalize_choice` for payment, `PRODUCTION_STATUSES`, limit from 1 to 500 with a default of 50) and adds `matched_plates`. `get_order_detail` reads the timeline, the delivery and the declarations through those domains' services. `export_orders` builds the openpyxl workbook and the file name. `pesos` does the half-up rounding.
- `app/orders/repository/orders.py`: `OrderListRow`, `list_orders` (every filter is a bound parameter, the query is built with `psycopg.sql`) and `get_order_list_row`. `order_detail`'s plate SELECT now also selects `is_possible_duplicate`.
- `app/orders/repository/plates.py`: `MatchedPlate` and `plates_with_number` (the `find_orders_for_plate` rule). Both are exported from `repository/__init__.py`.
- `app/orders/__init__.py`: the dependency rule now includes `app.production`.
- `app/production/service.py`: `PRODUCTION_STATUS_LABELS` moved here from `routes.py`, plus `DeliveryInfo` and `order_delivery`. `app/production/api.py` maps them to `ProductionDeliveryOut`. `routes.py` dropped the labels and its unused imports, and `app/web/app.py` imports the labels from the service.
- `app/declarations/service.py`: `order_declarations` wraps `list_declarations_by_production_order`.
- `app/web/app.py`: `csrf.exempt` and `register_api` for `orders_api_bp`, and a docstring line for it.
- `openapi.json` and `frontend/src/lib/api/schema.d.ts` regenerated. `frontend/src/features/production/schemas.ts` has a comment that now points to the labels' new home.
- `tests/api/test_orders_api.py` (new, 47 tests). `tests/api/test_openapi.py` adds the three operations to `EXPECTED_OPERATIONS`.
- Docs: docs/WEB.md gets an "Orders endpoints" subsection (filters table, messages, answers, export name and columns). docs/MIGRATION_PLAN.md's orders row now lists the filters and `/api/orders/export.xlsx`. docs/DOMAINS.md covers the service reads, the repository functions, `order_delivery` and the moved labels. CLAUDE.md's `app/orders/` bullet names `api.py` and `/api/orders`.

## Acceptance criteria
1. [x] Unfiltered list: `TestList::test_newest_first_with_the_item_keys` checks newest first and the exact keys. `test_fifty_by_default_and_limit` checks 52 seeded orders give 50, `limit=2` gives 2 and `limit=500` gives 52. Pass.
2. [x] Each filter narrows the list: `TestFilters::test_dates_are_inclusive` covers from, to, both and blank. `test_customer_is_partial_and_case_insensitive` covers customer. `test_payment_method_any_spelling` covers `credito`, `Crédito` and `CRÉDITO`. `test_production_status` and `test_filters_combine` cover the rest. Pass.
3. [x] `q`: `test_q_matches_order_number_plate_and_plate_to` covers part of an order number, `abc 1` finding `ABC123`, and part of a `plate_to`. Pass.
4. [x] `plate_number`: `test_plate_number_is_exact_and_skips_voided_plates` checks that `matched_plates` holds only that plate, `ABC12` returns nothing and an order whose only match is voided is left out. `[]` without the lookup is checked in TestList. Pass.
5. [x] `order_number=100` does not return `1001` (`test_order_number_is_exact`). Pass.
6. [x] Bad filters (bad from/to, from after to, payment, status, limit 0/501/abc) answer 400 `invalid_filter` with the exact messages (`test_bad_filter_is_400`, 8 cases). Pass.
7. [x] Totals: `TestTotals::test_only_priced_live_plates_count` builds an order with 2 x 1954000.50 live, a voided plate, an annulled plate and an unpriced flagged plate. The list and the detail both give `total == 3908001`, `plate_count == 5` and `is_possible_duplicate` true. Pass.
8. [x] Detail: `TestDetail` checks the header, the customer and `null` without one, the plates' keys and `unit_price`, the events after `advance_order`, `delivery` (`null` before delivery, legacy once delivered), declarations `[{id, status}]` and 404 `not_found`. Pass.
9. [x] Export: `TestExport::test_filtered_workbook` checks the xlsx content type, `pedidos_2026-01-01_2026-01-31.xlsx`, the header row and each row's cells. `test_file_name_without_bounds` checks `pedidos_inicio_<today>`, `test_bad_filter_is_400` the 400, and `test_limit_is_ignored` that `limit` has no effect. Pass.
10. [x] Permissions: `TestPermissions` covers 401 on all three, 403 without either permission, and orders.capture alone (a custom role). That role gets 200 on the plate_number and order_number lookups, and 403 on the unfiltered list, `q`, a blank lookup, the detail and the export. Pass.
11. [x] `Cache-Control: no-store` is asserted on the 200 list, the detail, the xlsx and every error through `_assert_error`. Pass.
12. [x] `python -m app.openapi_export --check` exits 0. `openapi.json` has `/api/orders` with the query parameters `from, to, customer, payment_method, production_status, q, plate_number, order_number, limit`, plus `/api/orders/{order_id}` and `/api/orders/export.xlsx`. `npm run gen:api:check` printed "schema.d.ts matches openapi.json".
13. [x] `tests/web` and `tests/api/test_production_api.py` pass unchanged as part of the 2276-test run below.
14. [x] Docs: docs/WEB.md has "Orders endpoints" with `/api/orders/export.xlsx`, docs/MIGRATION_PLAN.md lists `GET /api/orders/export.xlsx`, and CLAUDE.md's `app/orders/` bullet names `api.py` and `/api/orders`.
- Round 2: `TestExport::test_text_is_never_a_formula` seeds `=2+2` as the order number, `=1+1` as the customer and `=HYPERLINK(1)` as the city. Each exported cell has `data_type == "s"` and the literal value. Pass.
- Requirement 9: `test_export_is_not_taken_for_an_order_id` checks that `/export.xlsx` answers the workbook and `/{id}` answers the order.

## Validation
- Round 2: `factory/bin/gate 052-add-the-orders-read --quick tests/api/test_orders_api.py`: ruff and mypy clean, 48 passed.
- `factory/bin/gate 052-add-the-orders-read --quick tests/api/test_orders_api.py`: ruff and mypy clean, 47 passed.
- `factory/bin/gate 052-add-the-orders-read --quick tests/api tests/web tests/core -n auto`: ruff and mypy clean, 2276 passed.
- `python -m app.openapi_export --check`: exit 0.
- `cd frontend && npm run gen:api && npm run gen:api:check`: pass.
- `cd frontend && npm run typecheck && npm run lint`: pass.

## Log
### Round 1
- Built the spec as written. Backend only, with no screen, so the UI design workflow didn't apply.
- Opened draft PR #249.

### Round 2
- review-security (CHANGES), finding 1, export formula injection: `_workbook` now marks every text cell `data_type = "s"`, so openpyxl writes `=...` as a literal string. I added `test_text_is_never_a_formula` and a line in docs/WEB.md. Pushed as "Keep the export text cells literal, never formulas".
- review-code (PASS) notes: its formula note is fixed by the same change. I left the duplicate `_blank` helper in `api.py` and `service.py` as it was. It is two lines, and the API checks permissions before it calls the service.
- Round 1's gate passed (2413 tests).
