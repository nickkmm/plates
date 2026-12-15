ESCALATE

## Summary
- Adds a read-only `/api/orders` API: a filtered list with exact `plate_number`/`order_number` lookups, one order's detail, and an Excel export.
- The delivery block and `PRODUCTION_STATUS_LABELS` moved into `app/production/service.py`. `/records`, `/ingest` and the production API behave as before.
- Round 1's security review found a formula-injection hole in the Excel export. Round 2 fixed it (text cells are written as literal strings) and added a test for it.
- Round 2 gate: PASS (2414 tests). Code and security reviews: both PASS.
- This needs a person: it adds new route permissions, including a partial access path for `orders.capture`.

## Why
Every acceptance criterion is met, the final gate and both reviews pass, and the change stays inside intake's Scope. There is no migration, env var, compose/Dockerfile, CI or dependency change, and the docs (WEB.md, MIGRATION_PLAN.md, DOMAINS.md, CLAUDE.md) are updated. But the PR adds route permissions on order and money data. The project rules ask a person to check any change to route permissions before merging, so I recommend waiting for that check.

## Acceptance criteria
1. Unfiltered list (newest first, exact keys, 50 by default, `limit` works): met. `TestList` covers it, per build.md.
2. Each filter narrows the list (from/to inclusive, customer, payment method in any spelling, production status, a combination): met. `TestFilters`.
3. `q` matches by order number, plate (`abc 1` finds `ABC123`) and `plate_to`: met.
4. `plate_number` is exact, `matched_plates` holds only the matched plate, voided plates are skipped: met.
5. `order_number` is exact (`100` doesn't return `1001`): met.
6. Bad filters answer 400 `invalid_filter` with the Spanish messages: met (8 cases).
7. Totals count only priced, live plates, as whole pesos (`ROUND_HALF_UP` in `pesos`). `plate_count` and the duplicate flag are right: met. `TestTotals`.
8. Detail (header, customer or null, plates with flags, events, delivery, declarations, 404): met. `TestDetail`.
9. Export (content type, file name, headers, rows, `inicio` when `from` is missing, 400, `limit` ignored): met. `TestExport`, plus the round-2 formula test.
10. Permissions (401, 403, `orders.capture` limited to exact lookups): met. I spot-checked `app/orders/api.py`: the list is decorated `records.view`/`orders.capture` and answers 403 when `records.view` is missing and both lookups are blank. The detail and the export need `records.view` only. `TestPermissions` covers this.
11. `Cache-Control: no-store` on every answer: met. A blueprint `after_request` sets it, and the tests assert it.
12. Contract regenerated: met. `openapi_export --check` and `gen:api:check` pass, per build.md and the gate.
13. Existing `tests/web` and production API tests pass unchanged: met. The full suite passes in round 2.
14. Docs: met. I confirmed with grep that `export.xlsx` is in docs/WEB.md and docs/MIGRATION_PLAN.md, and `/api/orders` is in CLAUDE.md.

## For the human
Recommendation: don't merge yet, until you have checked the route permissions below.

The project rules call for a person's check whenever a change touches route permissions. Nothing else in the PR needs one: no migration, env var, compose, Dockerfile or dependency change, and the cash-summary totals are untouched.

What to check:
- **`orders.capture` alone can call `GET /api/orders` when it gives a non-blank exact `plate_number` or `order_number`.** That user then sees the order's list row: customer (`requested_by`), cities, total in pesos, payment method and production status. This is meant for the point of sale's inline duplicate warnings, and the spec and the security review accept it. Please confirm that a point-of-sale-only user may see an order's total and payment method this way. Also note that `order_number` is easy to guess, since order numbers run in sequence.
- The detail and the export need `records.view`. The detail returns the customer's personal data (document number, phone, email, address) to the same people who already see it in `/records/<id>`.
- The export writes text cells as literal strings (`_EXPORT_TEXT_COLUMNS` in `app/orders/service.py`). Those column numbers must stay in step with `EXPORT_HEADERS`.

Files to look at:
- `app/orders/api.py`: the permission checks and the `_blank` lookup gate
- `app/orders/service.py`: `search_orders`, `export_orders`, `_workbook`, `pesos`
- `app/orders/repository/orders.py`: `list_orders`, `get_order_list_row` (the SQL is built with `psycopg.sql`)
- `app/production/service.py`: `order_delivery` and the moved labels
- `tests/api/test_orders_api.py`: `TestPermissions`
