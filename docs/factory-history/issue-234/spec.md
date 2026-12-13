# Require customer document type and number on orders, fill missing types, and show them apart

> Issue #234: Require customer document type and number on orders, fill missing types, and show them apart

## Summary
- Customer edits (`/customers` screen and `PATCH /api/customers/<id>`) refuse a document number with no document type; a type with no number is still allowed.
- New migration `0020` sets `document_type` (`NIT` or `CÉDULA`, from the number's format) on the ~10 customers that have a number but no type, and touches nothing else.
- `POST /ingest` refuses to save an order until both the customer's document type and number are filled in. It shows a Spanish error under each missing field and gives the form back exactly as it was typed. A locked number now reaches the server through a hidden mirror field.
- The customers list shows "Tipo doc." and "N° documento" as two columns, and the side-panel summary shows the type and the number separately.
- High risk: the migration rewrites production rows on deploy, and a bad /ingest check would stop order capture.

## Context
**Customer rules.** `app/customers/service.py`: `update_customer` merges the stored row with the changes, then calls `_validate(merged)`. `_validate` returns `{field: Spanish message}` (a blank name, or a vocabulary value outside `_CHOICE_FIELDS`) and canonicalizes vocabulary values in place. Errors are raised as `CustomerValidationError(fields)`, which `app/customers/api.py` turns into a 400 `invalid_fields` with `fields`. On the front end, `frontend/src/features/customers/components/customer-form.tsx` already puts every `invalid_fields` entry under its field (`setError(field, {type: "server", ...})`), and `customer-form-fields.tsx` shows `errors.document_type?.message` under the "Tipo de documento" select. So a new server message for `document_type` shows up with no front-end change. Tests: `tests/core/test_customers_service.py` (unit, `_errors` helper) and `tests/api/test_customers_api.py`.

**Vocabulary.** `app/shared/normalize.py`: `DOCUMENT_TYPES = ("NIT", "CÉDULA", "CÉDULA DE EXTRANJERÍA", "OTROS")`.

**Migrations.** `app/migrations/0001…0019`. The last one is `0019_refresh_tokens.sql`, so the new file is `0020_…`. `app/migrations/0005_customer_types_and_person_fields.sql` is a model for a data migration: a header comment, then plain `UPDATE … WHERE …` statements that are naturally idempotent. `init.sql` lists every migration in its `INSERT INTO schema_migrations` (the `('0019_refresh_tokens.sql')` row is near line 351). `tests/test_schema_migrate.py` tests each migration by reading its SQL and applying it twice (`test_0005_customer_types_renames_clears_and_is_safe_to_apply_twice`, the `_0019_SQL` tests), and `test_fresh_init_sql_records_every_migration_and_applies_none` checks the `init.sql` row. The `customers.document_type` row is documented in `docs/DATABASE.md` (near line 288), and migration `0005` has its own paragraph there (near line 298). In this environment, writing to `app/migrations/*.sql` needs the owner's approval: the builder may have to ask for it.

**/ingest.** `app/orders/routes/ingest.py`, `ingest_post`:
1. Re-checks a declaration and refuses it with `error` plus the sticky form (`_sticky_header_from_form`, `_sticky_lines_from_form`).
2. `_rows_from_form` validates the header and lines (it raises `ValueError`).
3. Then either the "Reemplazar" path (`replace_order`) or the normal path: order-number collision, then plate duplicates, then `resolve_or_create_customer(..., **customer_fields_from_form(request.form))` and `process_rows`.

`customer_fields_from_form` (`app/web/helpers.py`) reads `customer_document_type` / `customer_document_number`. `resolve_or_create_customer` fills only the empty columns (`COALESCE`). Pre-fill comes from `_form_from_pedido` (number only, never a type), `_form_from_declaration` (the matched customer's stored values) and the JS `autofillCustomer` in `app/web/templates/ingest.html`.

The JS locks a field the matched customer already has. `documentType` is locked with `_lockSelectWithMirror`: the select is disabled and a hidden `documentTypeLocked` input with the same name carries the value. `documentNumber` is locked with `_lockPlainField` (only `disabled`), so **a locked number is not submitted today**. The "Cliente" fieldset's help text says the fields are "todos opcionales". The template shows a single `.error` banner (`{% if error %}`). Messages in this template use voseo ("Completá", "Elegí").

Tests: `tests/web/test_ingest.py` (`TestIngestPostRoute`, plus the declaration tests using `_declaration_form`) and `tests/web/test_ingest_pdf.py` (`test_parsed_lines_save_through_the_ordinary_ingest_post`). Most of their POSTs send no document fields. `test_ingest_pdf.py` near lines 231 and 254 asserts the exact markup `name="customer_document_number" id="documentNumber" value="…"`.

**Customers screen** (Next.js, `frontend/src/features/customers/`). `schemas.ts` has `formatDocument` ("NIT 900123456", or "" when there is no number, which hides a lone type). It is used only by `components/customers-table.tsx` (column `id: "document"`, header "Documento") and `components/customer-panel.tsx` (summary `[type, formatDocument(data)].join(", ")`). `lacksData` decides the "Sin datos" badge. Tests: `frontend/test/customers.test.tsx` (asserts "NIT 900123456" near line 123) and `frontend/test/customers-schema.test.ts`. There are also stories (`customers-table.stories.tsx`) and `frontend/e2e/customers.spec.ts`. Search by number is `search_customers` in the service, which this job does not change.

**Design references** (21st.dev, for the list's column layout and the error-under-field treatment):
- Users List Datatable: https://21st.dev/@shadcnstore/components/datatable-1. Reference for short, scannable column headers in a dense people/customers table.
- Records Table: https://21st.dev/@theshanelevine/components/records-table. Reference for neutral empty-cell markers next to filled cells in adjacent columns.
- Field (with error): https://21st.dev/@coss.com/components/field. Reference for a short error line directly under a select or input.
- Email Field with Error State: https://21st.dev/@cnippet-dev/components/v-label-15. Reference for error text tied to its control (red text plus an invalid border), not only a page banner.

## Requirements
1. **Customer rule.** In `app/customers/service.py`, add `MSG_DOCUMENT_TYPE_REQUIRED = "Elige el tipo de documento para este número."`. In `_validate`, when the merged `document_number` is not empty, `document_type` is empty (None), and `document_type` has no error yet, set `errors["document_type"] = MSG_DOCUMENT_TYPE_REQUIRED`. The rule must not fire for a type with no number, or for a customer with neither. It reaches both the screen and `PATCH /api/customers/<id>` through `update_customer` (400 `invalid_fields`, `fields.document_type`). Update `frontend/src/features/customers/schemas.ts`'s comment block only if needed. No client-side Zod rule is required.
2. **Migration.** Add `app/migrations/0020_fill_customer_document_type.sql`, with a header comment in the style of `0005`. It runs one or two `UPDATE customers` statements that only touch rows where `(document_type IS NULL OR btrim(document_type) = '')` and `btrim(coalesce(document_number, '')) <> ''`. Let `n = regexp_replace(document_number, '[.[:space:]]', '', 'g')`:
   - set `'NIT'` when `n ~ '^[0-9]+-[0-9]$'` (check digit after a dash) or `n ~ '^[89][0-9]{8}$'`;
   - otherwise set `'CÉDULA'`.
   It never changes `document_number` or any other column, and running it twice changes nothing the second time. The values are spelled exactly as in `normalize.DOCUMENT_TYPES`.
3. Add `('0020_fill_customer_document_type.sql')` to the `INSERT INTO schema_migrations` in `init.sql`.
4. In `docs/DATABASE.md`, add a short paragraph on migration `0020` (the rule above, which rows it touches, that it is idempotent) and update the `document_type` row: a number now requires a type through the customer edit and /ingest, and a type without a number is allowed.
5. Add tests to `tests/test_schema_migrate.py` (same style as the `0005` test) that apply the SQL twice over seeded customers and assert each case:
   - `900123456-7` gives NIT;
   - `800.123.456-1` gives NIT;
   - `900123456` gives NIT;
   - `1012345678` gives CÉDULA;
   - `123456789` (9 digits not starting with 8/9) gives CÉDULA;
   - a row with an existing type (e.g. `OTROS` + `900123456`) is unchanged;
   - a row with a type and no number is unchanged;
   - a row with neither is unchanged;
   - a blank-string type with a number is filled;
   - no `document_number` changes.
6. **/ingest check.** In `ingest_post`, right after the declaration re-check and before `_rows_from_form`, any duplicate check or any write, when no earlier error is set, compute the missing document fields from `request.form`:
   - `customer_document_type` is missing when `normalize_choice(value, DOCUMENT_TYPES)` is None;
   - `customer_document_number` is missing when it is blank after stripping.

   If either is missing, refuse the save. Set a banner `error` ("Completá el tipo y el número de documento del cliente antes de guardar."), `header = _sticky_header_from_form(request.form)` and `lines = _sticky_lines_from_form(request.form)`, keep `declaration_id` when there is one, and pass a `field_errors` dict to the template with these messages:
   - `{"customer_document_type": "Elegí el tipo de documento del cliente."}`
   - `{"customer_document_number": "Escribí el número de documento del cliente."}`

   This applies to the normal path, the `replace_order` path and declaration-backed orders alike. Put the logic in a small helper in `ingest.py`.
7. In `ingest.html`, render each `field_errors` message directly under its control in the "Cliente" fieldset (a small element with the existing red tone, e.g. a `.field-error` rule next to `.error`). Mark both labels as required (e.g. a trailing `*`), and change the help text so it no longer says every field is optional: type and number are required, the rest optional. Keep the exact attribute order `name="customer_document_number" id="documentNumber" value="…"` so the existing `test_ingest_pdf.py` assertions hold. Do not add `required` attributes; the server check is the gate.
8. **Locked number is submitted.** In `ingest.html`, give `documentNumber` a hidden mirror (`<input type="hidden" name="customer_document_number" id="documentNumberLocked" disabled>`) and lock it with `_lockSelectWithMirror('documentNumber', 'documentNumberLocked', …)` in both places of `autofillCustomer`, so a matched customer's stored number is posted. Update the comment above `_lockSelectWithMirror` to match. A field the customer lacks stays editable, as today.
9. Pre-fill stays as it is (pedido, declaration, matched customer). Nothing is guessed: no type is inferred on /ingest.
10. **Existing /ingest tests.** Every existing test in `tests/web/test_ingest.py` and `tests/web/test_ingest_pdf.py` that expects a save must now send a document type and number (for example through the shared form helpers, `_declaration_form`, or a module-level dict of defaults). Their assertions must not be weakened.
11. **New /ingest tests** in `tests/web/test_ingest.py`, each asserting that no row is inserted in `production_orders` / `plates` / `customers` and that the right error text is shown:
    - both fields missing: both field messages;
    - only the type missing: only the type message;
    - only the number missing: only the number message;
    - an invalid type (`PASAPORTE`): the type message;
    - the "Reemplazar" path (`replace_order=1`) with a missing field leaves the existing order untouched;
    - an existing customer whose stored document has a type but no number, posted without a number, is refused;
    - after a refusal, the response still holds what was typed (order number, `requested_by`, a plate number, phone);
    - a declaration-backed POST with a missing number is refused and keeps the hidden `declaration_id`.

    Also add a positive test: an existing customer with a type and no number, posted with a typed number, saves the order and the customer gets that number. And add a template test that the page contains `id="documentNumberLocked"`.
12. **Customers list.** In `customers-table.tsx`, replace the "Documento" column with two columns, using the same `helper.accessor` style as "Tipo" (empty value → `""`, the usual empty marker):
    - `id: "document_type"`, header "Tipo doc.", value `row.document_type ?? ""`;
    - `id: "document_number"`, header "N° documento", value `row.document_number ?? ""`.
13. **Panel summary.** In `customer-panel.tsx`, the summary becomes `[data.type, data.document_type, data.document_number && \`N° ${data.document_number}\`].filter(Boolean).join(", ")`, so it shows e.g. "CLIENTE, CÉDULA, N° 1032456789", and "CLIENTE, CÉDULA" for a type with no number. Update the comment. Remove `formatDocument` from `schemas.ts` (and from `features/customers/index.ts` if it is exported there), since nothing else uses it.
14. Add `customer.document_type` to the list `lacksData` checks, so a customer with only a document type no longer shows "Sin datos".
15. Update the front-end tests: `frontend/test/customers.test.tsx` asserts the two headers and separate cells (`NIT` and `900123456` in different cells), and that a row with a type and no number shows the type. Add a panel test (or extend an existing one) for the summary with a type and no number, and a test that a 400 `invalid_fields` `{document_type: "Elige el tipo de documento para este número."}` shows under the "Tipo de documento" field. Update `customers-table.stories.tsx` and `frontend/e2e/customers.spec.ts` if they reference the old column.
16. Add service tests to `tests/core/test_customers_service.py` (number without type gives `MSG_DOCUMENT_TYPE_REQUIRED` on `document_type`; type without number is fine; neither is fine; an invalid type with a number keeps `MSG_INVALID_DOCUMENT_TYPE`) and an API test to `tests/api/test_customers_api.py` (PATCH clearing `document_type` on a customer with a number gives 400 `invalid_fields` with `fields` == `{"document_type"}`, and the row is unchanged).
17. **Docs.**
    - `docs/WEB.md`: the PATCH `/api/customers/{customer_id}` row lists the new 400 case (a number without a type), and the /ingest section states that a save needs the customer's document type and number (with field errors), plus the locked-number mirror.
    - `docs/DOMAINS.md`: the `update_customer` row mentions the new rule.
    - The `/api` models do not change, so `openapi.json` and `schema.d.ts` must stay unchanged.

Page pattern: the customers screen is **Pattern 1, List / Index** (the panel is a slide-over inside it). /ingest is **Pattern 3, Form**. Neither pattern changes.

## Acceptance criteria
1. `pytest tests/core/test_customers_service.py` passes, including a test where `update_customer` on a customer with `document_number="900123456"` and a change `{"document_type": None}` raises `CustomerValidationError` with `fields == {"document_type": "Elige el tipo de documento para este número."}`, and a test where `{"document_number": None}` on a customer with a type succeeds.
2. `pytest tests/api/test_customers_api.py` passes. A `PATCH /api/customers/<id>` with `{"document_type": null}` for a customer with a number returns 400 `invalid_fields` and the row is unchanged.
3. `app/migrations/0020_fill_customer_document_type.sql` exists. `init.sql` contains `('0020_fill_customer_document_type.sql')`. `pytest tests/test_schema_migrate.py` passes, with a test that applies 0020 twice and checks every case in Requirement 5.
4. `git diff origin/main -- app/migrations` shows only the new file added (no edit to an applied migration).
5. `pytest tests/web/test_ingest.py tests/web/test_ingest_pdf.py` passes, including the refusal tests of Requirement 11. Example: `POST /ingest` with a valid order and plate but no `customer_document_type`/`customer_document_number` returns 200, inserts no `production_orders` row, and the HTML contains "Elegí el tipo de documento del cliente." and "Escribí el número de documento del cliente." plus the typed order number.
6. A `POST /ingest` with `replace_order=1` and no document number leaves the existing order and its plates as they were (test).
7. A `POST /ingest` with `customer_document_type=CÉDULA` and `customer_document_number=123` for a new customer saves the order, and the customer row has both values (test).
8. `GET /ingest` HTML contains `id="documentNumberLocked"`, and `ingest.html`'s `autofillCustomer` locks `documentNumber` through `_lockSelectWithMirror` (grep the template).
9. Run the app from the worktree, open `/ingest`, type a known customer with a full document, and save a valid order: it saves. Type a known customer that has a type but no number: the number input stays editable, and saving with it empty shows the error under "N° de documento" with the rest of the form kept.
10. `cd frontend && npm test -- --run` passes. `customers.test.tsx` shows the headers "Tipo doc." and "N° documento" with `NIT` and `900123456` in separate cells, and a type-only customer shows its type.
11. On `/customers` (Next.js dev server), the list shows two document columns, and opening a customer shows a summary like "CLIENTE, CÉDULA, N° 1032456789". A customer with a type and no number shows its type in both places.
12. `git grep -n formatDocument -- frontend/src frontend/test` returns nothing.
13. `git diff origin/main -- openapi.json frontend/src/lib/api/schema.d.ts` is empty.
14. `docs/DATABASE.md` mentions `0020`, and `docs/WEB.md` describes the new PATCH 400 case and the /ingest document requirement.

## Out of scope
- Requiring a document **number** when a customer has only a type, or changing the customers with a type and no number (the owner wants them left as they are).
- Order creation outside the /ingest form: `records.py` (`record_save`), `app/orders/service.py` and the duplicates review resolve the customer by name only and stay unchanged.
- Guessing a document type on /ingest or in `_form_from_pedido` (the NIT/CÉDULA inference belongs only to the one-off migration).
- The declaration screens (they already show type and number separately) and the public declaration form.
- A DB `CHECK` constraint, a change to `DOCUMENT_TYPES`, or a change to `resolve_or_create_customer`'s never-overwrite behaviour.
- Changing `search_customers`, any `/api` model, `openapi.json` or the generated client.
- Restyling /ingest beyond the field errors and the required markers, or redesigning the customers screen beyond the two columns and the summary.
- Any change to `factory/checks.sh` or `factory/config.json`.

## Assumptions
- The /ingest check runs before `_rows_from_form`, so a missing document is reported first even when other header or line errors also exist. Reason: intake says "before any duplicate check or write", and it is the cheapest point that still keeps the sticky form.
- An unrecognised document type value posted to /ingest counts as missing. Reason: the select only offers `DOCUMENT_TYPES`, so any other value is a tampered or stale post.
- No HTML `required` attributes on the two /ingest fields, only the server check and visible markers. Reason: the owner asked for a Spanish error under each field, and the lock/mirror toggling makes native validation unreliable.
- The /ingest messages use voseo ("Elegí", "Escribí", "Completá") like the rest of `ingest.html`, and the customer-edit message uses the "tú" form intake gave ("Elige el tipo de documento para este número."), like the rest of the customers screen.
- The customer-edit rule also refuses an unrelated edit (e.g. the phone) on a legacy customer with a number and no type. Reason: the rule applies to the merged customer, as intake states, and migration 0020 leaves no such customer in production.
- The 9-digit NIT test strips dots and whitespace before matching, and the dash test runs on that same stripped value. Reason: intake says "once dots and spaces are removed".
- `lacksData` now counts `document_type`. Reason: the issue wants a lone type visible, so such a customer should not be flagged "Sin datos".
- The panel prefixes the number with "N° ". Reason: once type and number are separate values, the bare number needs a label to read as a document number.
- No client-side Zod rule for "number needs a type". Reason: the server error already lands under the field through `customer-form.tsx`, so this is the smallest change.
