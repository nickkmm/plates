STATUS: READY

# Build: Require customer document type and number on orders, fill missing types, and show them apart

## Summary
- Customer edits (`update_customer`, so `PATCH /api/customers/<id>` and the /customers screen) refuse a document number with no type; a type with no number is still allowed.
- Migration `0020_fill_customer_document_type.sql` fills `NIT`/`CÉDULA` on customers with a number but no type, idempotently, and is recorded in `init.sql`.
- `POST /ingest` refuses an order until the customer's document type and number are both filled in, with a field error under each control and the form kept; a locked stored number is now posted through a hidden mirror.
- The customers list shows "Tipo doc." and "N° documento" as two columns; the panel summary reads "CLIENTE, CÉDULA, N° 1032456789".
- Round 2: the /ingest messages now use tú (UX review), and after a refusal the first invalid control gets `autofocus`. Draft PR #235.

## Design plan (frontend-design, short)
The change is small and stays inside two locked patterns (customers: Pattern 1 List with a slide-over; /ingest: Pattern 3 Form), so the plan is to change as little visual surface as possible:
- Colours and type: existing tokens only. /ingest reuses its own red (`#900` text, `var(--red)` border) already used by the `.error` banner; the field error is a small 0.85rem line under the control (refs: coss.com "Field" and cnippet "Email Field with Error State": error text tied to its control plus an invalid border, `aria-invalid` + `aria-describedby`).
- Required markers: a trailing `*` on "Tipo de documento" and "N° de documento", explained once in the fieldset help text. No native `required` (spec).
- Customers table (refs: shadcnstore "Users List Datatable" for short scannable headers, theshanelevine "Records Table" for neutral empty cells): two short headers "Tipo doc." / "N° documento", same accessor style as "Tipo", empty value renders the table's usual blank cell.
- Wireframe (list, 1280): `Nombre | Tipo | Tipo doc. | N° documento | Teléfono | Municipio`. Panel header: `NAME / CLIENTE, CÉDULA, N° 1032456789`.
- No new memorable element on purpose: this is a data-correctness change on staff screens.

## Changes
- `app/customers/service.py`: `MSG_DOCUMENT_TYPE_REQUIRED`; `_validate` adds it on `document_type` when the merged customer has a number, no type and no other type error.
- `app/migrations/0020_fill_customer_document_type.sql` (new): two `UPDATE customers` statements (NIT for `^[0-9]+-[0-9]$` or `^[89][0-9]{8}$` after stripping dots/whitespace, else CÉDULA), only on rows with a blank/NULL type and a non-blank number.
- `init.sql`: `('0020_fill_customer_document_type.sql')` in `INSERT INTO schema_migrations`.
- `app/orders/routes/ingest.py`: `_missing_customer_document(form)` helper; `ingest_post` runs it right after the declaration re-check and before `_rows_from_form`, sets the banner, sticky header/lines and `field_errors` (keeps `declaration_id`); passes `field_errors` to the template.
- `app/web/templates/ingest.html`: `.field-error` rule and `[aria-invalid]` border; `*` on both labels; new help text; per-field error spans; hidden `documentNumberLocked` mirror; `autofillCustomer` locks `documentNumber` with `_lockSelectWithMirror` in both places; comment updated. Attribute order `name="customer_document_number" id="documentNumber" value="…"` kept.
- `frontend/src/features/customers/components/customers-table.tsx`: "Documento" column replaced by `document_type` ("Tipo doc.") and `document_number` ("N° documento").
- `frontend/src/features/customers/components/customer-panel.tsx`: new summary and comment.
- `frontend/src/features/customers/schemas.ts`: `formatDocument` removed (it was not exported from `index.ts`); `lacksData` counts `document_type`.
- `tests/web/test_csrf.py` and `tests/web/test_roles.py`: their saving /ingest POSTs now send a document type and number.
- Tests: `tests/core/test_customers_service.py`, `tests/api/test_customers_api.py`, `tests/test_schema_migrate.py` (`TestFillCustomerDocumentType`), `tests/web/test_ingest.py` (module `_DOC` defaults added to every POST that must pass the check, `_declaration_form` includes them, new `TestIngestCustomerDocumentRequired`), `tests/web/test_ingest_pdf.py` (`_DOC` on its two POSTs), `frontend/test/customers.test.tsx`.
- Docs: `docs/DATABASE.md` (`document_type` row, migration `0020` paragraph), `docs/WEB.md` (PATCH 400 case, POST /ingest requirement and the mirror, `ingest.html` row), `docs/DOMAINS.md` (`update_customer` row).
- Stories and `frontend/e2e/customers.spec.ts` don't reference the old column, so they are unchanged (the e2e spec still passes).

## Acceptance criteria
1. [x] Service tests: `gate --quick tests/core/test_customers_service.py ...` passed; `test_document_number_without_a_type_is_refused` (`{"document_type": None}` on a stored `1144556677` customer gives exactly `{"document_type": "Elige el tipo de documento para este número."}`), `test_a_type_without_a_number_or_neither_is_fine[type_without_number]` (`{"document_number": None}` succeeds), `[neither]`, and `test_invalid_type_with_a_number_keeps_the_invalid_message`.
2. [x] `tests/api/test_customers_api.py` passed, incl. `test_clearing_the_type_of_a_customer_with_a_number_is_400` (400 `invalid_fields`, `fields == {"document_type"}`, row unchanged).
3. [x] Migration file exists, `init.sql` has the row, `tests/test_schema_migrate.py` passed incl. `test_0020_fills_missing_types_from_the_number_and_is_safe_to_apply_twice` (all ten cases of Requirement 5, applied twice, numbers untouched) and `test_fresh_init_sql_records_every_migration_and_applies_none`.
4. [x] `git diff origin/main --stat -- app/migrations`: only `0020_fill_customer_document_type.sql | 26 +++`.
5. [x] `gate --quick tests/web/test_ingest.py tests/web/test_ingest_pdf.py` passed; `test_a_missing_document_field_refuses_the_save[both_missing|type_missing|number_missing|invalid_type]` check the messages, no rows in `production_orders`/`plates`/`customers`; `test_a_refusal_gives_the_form_back_as_typed` checks order number, `requested_by`, plate and phone.
6. [x] `test_replace_order_with_a_missing_field_leaves_the_existing_order`: counts and the existing plate unchanged.
7. [x] `test_new_customer_saves_with_both_fields` (CÉDULA + `123` saved on the new customer); also `test_existing_customer_with_a_type_gets_the_typed_number`, `test_existing_customer_with_a_type_but_no_number_is_refused_without_one`, `test_declaration_backed_post_without_a_number_is_refused` (keeps the hidden `declaration_id`).
8. [x] `test_page_has_the_locked_number_mirror`: GET /ingest has `id="documentNumberLocked"` and `_lockSelectWithMirror('documentNumber', 'documentNumberLocked', match.document_number)`.
9. [x] Ran Flask from the worktree on port 5480 against the job DB `plates_test_38` (seeded user + "CLIENTE COMPLETO" CÉDULA 1032456789 and "CLIENTE SOLO TIPO" CÉDULA without number), driven with Playwright (agent-browser is not installed on this machine). At 1280 and 375 px: typing "CLIENTE COMPLETO" disabled `documentNumber` and enabled the mirror with `1032456789`; saving showed "Registrado". Typing "CLIENTE SOLO TIPO" left the number editable; saving with it empty showed the banner and "Escribe el número de documento del cliente." under "N° de documento *", no type error, and kept the order number, name and phone; nothing saved.
10. [x] `npm test -- --run`: 26 files, 161 tests passed. `customers.test.tsx` checks the headers "Tipo doc." and "N° documento", `NIT` and `900123456` in separate cells, a type-only row showing "CÉDULA DE EXTRANJERÍA" (and not "Sin datos"), the panel summaries "CLIENTE, CÉDULA, N° 1020304050" and "CLIENTE, CÉDULA", and the `document_type` 400 message under "Tipo de documento".
11. [x] `next dev` on port 5480 with the API stubbed (as in `e2e/customers.spec.ts`): the list showed the two columns (SOLO TIPO shows CÉDULA with an empty number cell), the panel for MARIA LOPEZ read "CLIENTE, CÉDULA, N° 1032456789" and for SOLO TIPO "CLIENTE, CÉDULA". `npx playwright test e2e/customers.spec.ts`: 5 passed (incl. axe light/dark).
12. [x] `git grep -n formatDocument -- frontend/src frontend/test`: no output.
13. [x] `git diff origin/main -- openapi.json frontend/src/lib/api/schema.d.ts`: empty; `npm run gen:api:check` passes.
14. [x] `docs/DATABASE.md` has the migration `0020` paragraph; `docs/WEB.md` has the PATCH 400 case and the /ingest requirement.

## Validation
- `factory/bin/gate 038-require-customer-document-type --quick tests/core/test_customers_service.py tests/api/test_customers_api.py tests/test_schema_migrate.py`: PASS (ruff, mypy, 99 passed).
- `factory/bin/gate ... --quick tests/web/test_ingest.py tests/web/test_ingest_pdf.py`: PASS; `-k DocumentRequired`: PASS (11 tests).
- `factory/bin/gate ... --quick tests/web/test_csrf.py tests/web/test_roles.py tests/web/test_login.py tests/web/test_permissions.py tests/web/test_users.py`: PASS (after the Stop-hook fix below).
- `frontend`: `npm run lint` PASS, `npm run typecheck` PASS, `npm test -- --run` PASS (one run in parallel with lint/typecheck had one timeout-sensitive failure; two reruns alone passed fully), `npm run gen:api:check` PASS.
- `npx playwright test e2e/customers.spec.ts` (next dev, PORT=5480): 5 passed.

## UX audit (375 and 1280 px, light)
Screenshots: /customers list, both panels, /ingest refused and saved, at both widths.
- labels: every changed control keeps its visible label; required marked with `*` and explained in the help text. PASS
- errors: the field message says what to do ("Escribe el número…", "Elige el tipo…"), never blames, sits under its control with `aria-describedby` and `aria-invalid`; the banner says how to recover; the form is kept. PASS
- forms: server-side gate only (spec); the typed values survive a refusal. PASS
- viewports: /customers has no page overflow at 375 (the table scrolls inside its card, as before); /ingest at 375 overflows only because of the legacy Jinja nav links (`A` elements in the top nav), pre-existing and outside this change; the new field errors wrap inside their column. PASS for the change
- empty-states: an empty type or number cell renders the table's usual blank cell, same as Tipo/Teléfono. PASS
- verbs, loaders, motion, surfaces, keyboard: nothing added (no new buttons, async states, animation or overlays). N/A
- Dark mode: the customers e2e axe scan runs light and dark and passed; /ingest has no dark theme.

## Log
### Round 1
- Implemented the spec: service rule, migration 0020 + `init.sql` + schema test, /ingest check with field errors and the locked-number mirror, customers table/panel/`lacksData`, tests and docs.
- Existing /ingest tests now send a module-level `_DOC` (`CÉDULA`, `1000000001`) on every POST, placed first in each dict so a test's own document values still win; `_declaration_form` includes it. No assertion was weakened.
- Pushed `7fa7edf` and opened draft PR https://github.com/nickkmm/plates/pull/235 (body without an AI-attribution line, per CLAUDE.md).
- Browser checks used Playwright (`agent-browser` is not on PATH here). The Flask check ran against the job test DB `plates_test_38`, so the local `plates` DB was not touched. `next dev` re-added a block to `frontend/AGENTS.md`; it was reverted, so the tree is clean.
- Stop-hook `checks.sh` run failed on 2 tests outside the /ingest test files that save an order without a customer document: `tests/web/test_csrf.py::TestIngest::test_ingest` and `tests/web/test_roles.py::TestPuntoVentaRole::test_can_save_an_order_through_ingest`. Added `customer_document_type`/`customer_document_number` to their POST data (assertions unchanged), reran every test file that posts to /ingest with `--quick` (PASS), and pushed `b6856ed`.

### Round 2
- review-ux (CHANGES), finding 1: the new /ingest strings used voseo, which docs/FRONTEND.md forbids. Changed them to tú: "Elige el tipo de documento del cliente.", "Escribe el número de documento del cliente.", "Completa el tipo y el número de documento del cliente antes de guardar.". Also changed "completalos" to "complétalos" in the Cliente help text, as asked. Updated `docs/WEB.md` and the tests, and added `test_messages_use_tu_not_voseo`. Now /ingest and the customer edit ("Elige el tipo de documento para este número.") both use tú.
- review-ux note (focus after a refusal): the first invalid control (the type select, otherwise the number input) now gets `autofocus`. `test_a_refusal_gives_the_form_back_as_typed` asserts it.
- review-ux and review-ui notes on the 375 px table: already checked in round 1. The customers table scrolls inside its card and the page doesn't overflow (screenshots at 375 and 1280 px).
- review-ui note (error span inside the `<label>`): not changed. The Cliente fieldset is a grid of `<label>` cells, so a span outside the label would become its own grid cell and break the layout. `aria-describedby` already ties the message to its control.
- review-ui note (hard-coded `#900`): not changed. It is the value the existing `.error` rule uses, and this legacy Jinja page has no theme token for it.
- review-code: PASS, no findings.
- Validation: `factory/bin/gate ... --quick tests/web/test_ingest.py tests/web/test_ingest_pdf.py` PASS. Pushed `e254445`.
