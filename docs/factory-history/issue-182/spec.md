# Assign gapless order numbers on save, behind the Siigo flag

> Issue #182: Add the gapless order-number counter, the cutover command and number assignment

## Summary

With `SIIGO_TRANSFERS_ENABLED` on, `POST /api/orders` assigns the next order number itself, inside the save transaction and without gaps, and the point of sale shows the number as "Se asigna al guardar". A command creates the counter at the cutover. With the flag off (the default, and production today) nothing changes. Siigo is never called.

## Context

- **Save**: `service.create_order` (`app/orders/service.py`) runs on the caller's connection, inserts exactly one order through `process_rows`, links the declaration (`_link_declaration`) and the customer pedido (`attend_customer_pedido`) by `order_id`, and returns `CreatedOrder(order_id, order_number, ...)`. `create_order` in `app/orders/api.py` commits and maps each exception to an answer. `_header_values` validates the header, number included, and is shared with `update_order`.
- **Drafts**: `app/orders/drafts.py` adds `order_number` notices and `existing_orders`.
- **Flag**: `transfers_enabled()` in `app/siigo/config.py`, read at call time; `tests/conftest.py` clears it for every test (`siigo_offline`). `tests/test_import_boundaries.py` lets `siigo` import only `shared`.
- **Number format**: `normalize_order_number` (`app/shared/normalize_fields.py`): 1 to 6 digits, stored as text without leading zeros. Old rows can still hold values such as `NT 895`.
- **Front end** (`frontend/src/features/orders/`): `order-number-field.tsx`, `text-field.tsx` (already has `readOnly` and `hint`), `validate-draft.ts`, `order-body.ts`, `hooks/use-save-order.ts` (toast with `order.order_number`, focus after a save), `hooks/use-draft-field.ts`, `order-form.tsx` (`onReplace`), `order-new-screen.tsx`, `app/(app)/orders/new/loading.tsx`. Queries follow `api/order-keys.ts` and `api/use-cities.ts`.
- **Tests**: `tests/api/test_orders_create_api.py`, `test_order_drafts_api.py`, `tests/test_schema_migrate.py`; `frontend/test/orders-*.test.tsx`, `ready-orders.test.tsx`, `frontend/e2e/orders-new.spec.ts` (stubs `/api`).
- **Migrations**: the last one on `main` is `0028`; open PR #301 adds `0029`.
- **References** (21st.dev, structure only):
  - [Field](https://21st.dev/@coss.com/components/field): label, disabled control and description as one unit.
  - [Label with Helper Text](https://21st.dev/@cnippet-dev/components/v-label-9): one muted line of help tied to the field.
  - [Label Disabled](https://21st.dev/@uiable/components/label-disabled): the label stays readable when the control can't be edited.
  - [Invoice Form with Line Item Dialog](https://21st.dev/@felipemenezes098/components/tsf-advanced-02): a document number that keeps its place in the header grid.

## Requirements

**Schema**
1. Migration `app/migrations/0030_order_number_counter.sql`, idempotent: `order_number_counter(id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id), last_number INTEGER NOT NULL, updated_at TIMESTAMP NOT NULL DEFAULT now())`, with no row. Same table and `schema_migrations` entry in `init.sql`, the table in `TABLES` (`tests/conftest.py`), covered in `tests/test_schema_migrate.py`.

**Save, with the flag on**
2. The typed `order_number` is ignored, valid or not. After every check, and as the last statement before `process_rows`, `create_order` runs one `UPDATE order_number_counter SET last_number = last_number + 1, updated_at = now() RETURNING last_number`, through a function of the orders repository, and stamps that number on every row. Never in `process_rows` or `app/migrate.py`.
3. No counter row: `409`, code `order_number_not_configured`, message starting "Falta configurar el último número de NT". Nothing is saved.
4. Refused before any write, as field errors (`400`), consuming no number: `replace=true` (key `replace`), and an ALISTAMIENTO order (key `requested_by`, the rule of `is_alistado`, reported even when the customer document is also missing).
5. The order-number collision check doesn't run and `confirm_order_duplicate` has no effect. The plate duplicate check, `confirm_duplicate`, the declaration link and the pedido link work as today.
6. `create_order` keeps returning the order id and the number, now the assigned one; the `201` body and the log line show it.

**Save, with the flag off**
7. Same behaviour as today. In the contract `OrderCreate.order_number` becomes optional and nullable; without it the answer is `400` with the field error "Escribe el número del pedido." on `order_number`.

**Drafts, with the flag on**
8. `POST /api/order-drafts` returns no `order_number` notice and an empty `existing_orders` for the three sources. A number read from the file still comes in `header.order_number`.

**Settings endpoint**
9. `GET /api/orders/settings` (`orders.capture`) answers `{"assigns_order_number": bool}` from the flag, `no-store` like the rest of the blueprint.

**Cutover command**
10. `python -m app.orders.cutover --last-number N` inserts the row. It refuses when the row exists, or when N is below the highest number in `production_orders.order_number`, naming that value. The highest number reads every run of 1 to 6 digits in a value, so `NT 895` counts as 895; longer runs are ignored.
11. `--advance-to N` moves the counter only forward. It refuses with the flag on, without a row, with N not above `last_number`, or with N below the highest number in plates.
12. Exactly one of the two options; N from 1 to 999998. Success prints the next number and exits `0`; a refusal prints one line to stderr, changes nothing and exits `1`.

**Point of sale, with the flag on** (page pattern: Form, page variant, unchanged)
13. The form waits for the settings: the existing loading skeleton meanwhile; if they fail, an error with "Reintentar" and no form. An already loaded form stays on screen during a refetch, even a failed one.
14. N.º de pedido is read-only, shows "Se asigna al guardar", isn't marked required, looks nothing up, and is never validated. If the draft came from a file that had a number, the hint is "Número en el documento: 4130".
15. The body sends `order_number: null`. The toast names the assigned number. After a save the focus goes to the first editable header field (Fecha).
16. *Reemplazar* is never offered.
17. If a save is refused with an error on `order_number` (the flag changed while the tab was open), the settings are read again so the field becomes the right one.

**Rules**
18. `openapi.json` and the typed client regenerated. No code comments or docstrings in new code. The settings stay in TanStack Query, never copied into a context.
19. Docs updated where this makes them wrong: `docs/DATABASE.md`, `docs/WEB.md`, `docs/DOMAINS.md`, `docs/FRONTEND.md` if it describes the field, `docs/LOCAL_DEVELOPMENT.md` (the flag is read now), `docs/MIGRATION_PLAN.md`, `docs/SIIGO_INTEGRATION.md` (status, command path, §5.1, §10). No new Markdown file.
20. The PR description lists the improvements made over the issue, each with its reason, including the command's path.

## Acceptance criteria

1. Two saves at the same time through two real pool connections (own setup and teardown, not `clean_db`) get consecutive numbers: the second waits for the first to commit. Test.
2. A save rolled back after its number was assigned consumes none: the next one gets that same number. Test on real connections.
3. With the flag on and no row, `POST /api/orders` answers `409` `order_number_not_configured` and no order or customer is stored. API test.
4. With the flag on, a body without a number, and one with a number already in use, both answer `201` with `last_number + 1`. API test.
5. With the flag on, `replace=true` and an ALISTAMIENTO order answer `400` with a Spanish message, and `last_number` doesn't change. API tests.
6. With the flag on, a repeated plate still answers `409 duplicate_plates` without consuming a number, and a declaration and a customer pedido are linked to the new order's id. API tests.
7. With the flag off, the existing create and draft tests pass without edits to their expectations, and a body without a number answers `400` on `order_number`. API test.
8. With the flag on, the drafts of a file, a declaration and a customer pedido have no `order_number` notice and no `existing_orders`. API test.
9. `GET /api/orders/settings` follows the flag, answers `401` without a session and `403` without `orders.capture`. API test.
10. The cutover refuses a second run, and an N below a stored `NT 895`; accepts an N equal to the highest. `--advance-to` refuses to go back, to run with the flag on, and to run without a row. Tests.
11. Playwright: with the flag on the field is read-only with "Se asigna al guardar", the posted number is null, and the toast shows the number the API returned; after loading a file, the hint shows its number.
12. Front-end tests: the skeleton and the retry of requirement 13, the focus of 15, no *Reemplazar* (16) and the refetch of 17.
13. `information_schema` is the same from `init.sql` and from the migrations (existing schema test), and the new table starts empty.

## Out of scope

- Any call to Siigo, `siigo_transfers`, transfer state on screens.
- Editing, renumbering, replacing or deleting saved orders (§5.7), including `PUT /api/orders/{id}`.
- Running the cutover or turning the flag on in any environment.

## Assumptions

- **The command is `app.orders.cutover`, not `app.siigo.cutover`.** It must read `production_orders`, and the issue, §4.1 and `tests/test_import_boundaries.py` all forbid that from `siigo`; §4.1 also says the counter belongs to `orders`. §10 already allowed another path. A naming call, to be shown in the PR.
- **The flag travels in a small orders endpoint**, one of the two options the issue gives. `auth` would otherwise depend on `siigo`.
- **Migration `0030`**, because open PR #301 already uses `0029`. The runner applies any file not recorded yet, so the merge order doesn't matter.
- **The highest number is read cautiously** (every run of digits). A wrong stop is fixed by correcting the order it names; a wrong pass would repeat numbers.
- **`--advance-to` also checks the highest number in plates**, since after a rollback staff type numbers by hand and a lower counter would repeat them.
- **`--last-number` works with the flag on**: it is how a missed step is fixed while saves answer `409`.
- **The missing-row message adds what to do** after the issue's text, as the copy rules ask.
