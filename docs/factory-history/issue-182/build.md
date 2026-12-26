STATUS: READY

# Build: Assign gapless order numbers on save, behind the Siigo flag

## Summary
- With `SIIGO_TRANSFERS_ENABLED` on, `create_order` takes the next number of `order_number_counter` right before `process_rows`, in the caller's transaction.
- `python -m app.orders.cutover` creates the counter (`--last-number`) or advances it (`--advance-to`).
- `GET /api/orders/settings` tells the point of sale who numbers orders; the field is read-only when the API does.
- With the flag off saving is unchanged; the point of sale makes one more request (settings) before it opens.

## Changes
- `app/migrations/0030_order_number_counter.sql`, `init.sql`, `tests/conftest.py`: the table, created empty.
- `app/orders/repository/order_number_counter.py`, `app/orders/cutover.py`: the counter's SQL and the command.
- `app/orders/service.py`, `api.py`, `schemas.py`, `drafts.py`: assignment, refusals, settings endpoint, drafts without number notices.
- `frontend/src/features/orders/`: settings query, `OrderSettingsGate`, assigned field, null number in the body, focus on Fecha, no Reemplazar, refetch after a refusal. The skeleton moved from `loading.tsx` into the feature so both use it.
- `openapi.json`, `schema.d.ts`, and seven docs in `docs/`.
- Merged `origin/main` (#301); the one conflict was the `schema_migrations` list of `init.sql`, both rows kept.

## Acceptance criteria
1. [x] Consecutive numbers for simultaneous saves: `tests/core/db/test_order_number_counter.py`, two real connections.
2. [x] A rollback consumes none: same file.
3. [x] 409 `order_number_not_configured`, nothing stored: `tests/api/test_order_numbering_api.py`.
4. [x] Missing and repeated numbers get `last_number + 1`: same file.
5. [x] `replace` and ALISTAMIENTO are 400, counter unchanged: same file.
6. [x] Duplicate plates consume no number; declaration and customer pedido linked: same file.
7. [x] Flag off: existing create and draft tests pass with no expectation edited; a missing number is 400: same file.
8. [x] Drafts without number notice or `existing_orders`: same file.
9. [x] Settings follow the flag, 401 and 403: same file.
10. [x] Cutover refusals: `tests/core/db/test_order_cutover.py`.
11. [x] Playwright: "an assigned order number is read-only, never sent, and named once saved" in `e2e/orders-new.spec.ts`.
12. [x] `frontend/test/orders-numbering.test.tsx`, 8 tests.
13. [x] `tests/test_schema_migrate.py`. Passed before the merge of `main`; not rerun locally after it, CI does.

## Validation
All local runs were before merging `origin/main`, except typecheck, lint and the comment check, which were repeated after it.
- Quick gate on the changed code and its callers: ruff and mypy pass, 281 of 282 tests passed; the failure was the missing `/api/orders/settings` in `EXPECTED_OPERATIONS`. Fixed; the rerun of 5 files passed (60 tests).
- Vitest, seven files covering the orders screens: 94 of 96 passed. One failure was a too-strict assertion in the new file (fixed, 8 of 8 pass); the other was a 5 s timeout in `boundaries.test.ts`, untouched by this change. It timed out in one combined run and passes alone (4 of 4). Which test failed in a second combined run of those two files wasn't captured.
- Playwright `orders-new.spec.ts`: 28 of 29; the first test timed out while `next dev` compiled and passed when rerun.
- `gen:api:check`, `typecheck`, `lint`, `check_new_comments.py`: pass.
- Not done: no manual run against the live API on port 5990. The API is covered by the API tests and the screen by Playwright with a stubbed API.

## Design plan
Pattern 3, Form (page variant), unchanged. The assigned number is a read-only input in the place of the typed one, so the grid keeps its shape. References on 21st.dev: coss.com Field, cnippet-dev v-label-9, uiable label-disabled, felipemenezes098 tsf-advanced-02 (label, muted read-only control, helper text under it).

# UX audit
Scope: N.º de pedido, the settings gate and the skeleton of `/orders/new`
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1. pass: no decoration added
2. n/a: no overlay added
3. n/a: no rename
4. pass: no destructive action added; Reemplazar is hidden with the flag on
5. pass: "Se asigna al guardar", "No pudimos abrir el nuevo pedido. Revisa tu conexión e inténtalo de nuevo."
6. pass: the read-only field is never validated; the others are unchanged
7. pass: no motion added
8. pass: Pattern 3, Form
9. pass: no sideways scroll at 375 px (measured)
10. pass: from the screenshots

## Visual
Screenshots taken locally with a stubbed API, not committed: 1280 light, 1280 dark, 375 light, all with a loaded file. The error state was not screenshotted.
60-30-10: neutral surfaces dominate, yellow only on Guardar pedido and the plates.
Paint issues: none. At 1280 the hint wraps to two lines.

## Domain skills
- pass: page-patterns, labels, forms, keyboard (focusable read-only field, focus to Fecha after a save), errors, loaders (layout-matched skeleton), verbs (Reintentar), viewports, colour-palette, typography, spacing, anti-slop, defaults
- n/a: surfaces (no overlay), icon-buttons (none), empty-states (none), motion, transitions, reduced-motion (no animation added)

## Fixes applied
The error state had no page title: it now shows "Nuevo pedido".

## Unproven
Screenshot of the error state; the skeleton under reduced motion (existing component, not changed).

## Log
### Round 1
Implemented the spec, merged `origin/main` and opened the draft PR.
