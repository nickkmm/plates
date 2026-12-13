ESCALATE

## Summary
- Issue #234 is built in one PR. Customer edits now refuse a document number that has no type. Migration `0020` fills in the missing types (`NIT` or `CÉDULA`) from the number's format. `POST /ingest` refuses an order until the customer's document type and number are both filled in. The /customers list shows the type and the number as separate columns.
- Round 2 passed: GATE: PASS on `e254445` (1984 tests passed), and the code, UI and UX reviews all say PASS. The only round-1 finding was voseo in the new /ingest copy, and it was fixed (the messages now use tú).
- The change stays inside intake's scope, and every acceptance criterion has convincing evidence. I spot-checked the migration, the /ingest check and the service rule.
- This has to be escalated: it adds a database migration that rewrites production customer rows when it deploys, and it changes `init.sql`. It also blocks order capture on /ingest until both document fields are filled in.

## Why
The work is complete, tested and consistent with the spec and the owner's decisions in the issue. Even so, the change adds `app/migrations/0020_fill_customer_document_type.sql` and an `init.sql` row. Migrations run against production on every push to `main`, and this one writes production data. Under this project's rules, that needs a person to check it before merging.

## Acceptance criteria
1. Service rule (a number without a type is refused; a type without a number is allowed): met. The `_validate` change in `app/customers/service.py` matches the spec, and the tests in `tests/core/test_customers_service.py` pass in the full suite.
2. PATCH `/api/customers/<id>` returns 400 `invalid_fields` and leaves the row unchanged: met. `test_clearing_the_type_of_a_customer_with_a_number_is_400` covers it.
3. Migration file, `init.sql` row and a test that applies the migration twice: met. I read the SQL. It has two idempotent `UPDATE`s, limited to rows with a blank or NULL type and a non-blank number. `NIT` goes to numbers matching `^[0-9]+-[0-9]$` or `^[89][0-9]{8}$` once dots and whitespace are removed; every other number gets `CÉDULA`. The test covers all ten cases.
4. No applied migration is edited: met. The diff adds only the new `0020` file, and the gate reports no protected paths changed.
5. /ingest refusals keep the form and save nothing: met. I read `_missing_customer_document` and where it runs: after the declaration re-check, before `_rows_from_form`, before any duplicate check and before any write. New tests cover both fields missing, one missing and an invalid type. Note: the spec's example used voseo strings. The tú versions replaced them on purpose after the UX review.
6. The "Reemplazar" path with a missing field leaves the existing order untouched: met (test).
7. A new customer with CÉDULA and `123` saves both values: met (test).
8. The locked-number mirror `documentNumberLocked` exists and is used through `_lockSelectWithMirror`: met (test and template).
9. Manual check of /ingest from the worktree: met. The builder ran it with Playwright at 1280 and 375 px against the job database.
10. Front-end tests: met. The builder reports 161 tests passing, with the two columns and the type-only cases asserted.
11. /customers screen in the dev server: met. The builder checked it on `next dev` with a stubbed API, and the e2e run passed 5 of 5, including the axe checks.
12. `formatDocument` is removed: met.
13. `openapi.json` and `schema.d.ts` are unchanged: met (they are not in the diff).
14. Docs updated: met. `docs/DATABASE.md` has the `0020` paragraph and the updated `document_type` row. `docs/WEB.md` and `docs/DOMAINS.md` are updated too.

## For the human
Recommendation: don't merge yet

The code, tests and reviews are all clean. I would merge once you have done these checks, which this project leaves to a person:

1. **Production data migration.** Read `app/migrations/0020_fill_customer_document_type.sql` and the `init.sql` row. On deploy it sets `document_type` on the roughly 10 customers that have a number and no type. Before merging, run the `WHERE` clauses as a `SELECT` against your local copy of the production database and confirm that each row would get the right `NIT` or `CÉDULA`. Pay attention to edge cases such as 9-digit cédulas starting with 8 or 9, which the rule would label NIT.
2. **Order capture becomes stricter.** After the merge, staff can't save any order on /ingest without the customer's document type and number, including orders that come from a pedido or a sworn declaration. Confirm that you want this from day one (`app/orders/routes/ingest.py`, `_missing_customer_document` and `ingest_post`; `app/web/templates/ingest.html`, the mirror and the field errors).
3. **Spec assumption to confirm.** Editing any field of a legacy customer that has a number and no type is now refused until a type is chosen. Migration `0020` should leave no such customer, but this is the reason the migration has to run correctly.
4. **Still unchecked by anyone:** the /customers table at 375 px while logged in. The builder saw it scroll inside its card. The UI and UX reviewers could not log in to check it.

Optional, not blocking: the `.field-error` span sits inside its `<label>`, so the error text becomes part of the field's accessible name (`ingest.html`). Older voseo strings in `ingest.py` (for example "Agregá al menos una placa.") could go in a separate cleanup.

Files: `app/migrations/0020_fill_customer_document_type.sql`, `init.sql`, `app/orders/routes/ingest.py`, `app/web/templates/ingest.html`, `app/customers/service.py`, `frontend/src/features/customers/components/customers-table.tsx`, `frontend/src/features/customers/components/customer-panel.tsx`, `tests/test_schema_migrate.py`, `tests/web/test_ingest.py`.
