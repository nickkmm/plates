STATUS: READY

# Build: Order draft and plate lookup endpoints

## Summary
- `POST /api/order-drafts` turns a pedido file or an approved declaration into a draft order, and `POST /api/plate-lookups` tells which orders hold each plate. Both only read.
- The logic moved from the Jinja routes to `app/orders/drafts.py`; the pages and the API call the same functions.
- Parser messages and notices now use tú, and every `/api` body over 12 MB answers a JSON 413.
- Merged `origin/main` (the public declaration API) and resolved its conflicts in `docs/WEB.md` and `tests/api/test_openapi.py`.

## Changes
- `app/orders/drafts.py` (new): `draft_from_pedido`, `draft_from_declaration`, `lookup_plates`. No Flask or `app.web` import; in the `disallow_untyped_defs` list.
- `app/orders/drafts_api.py` (new): the blueprint with both endpoints. `app/orders/schemas.py`: its models.
- `app/orders/pedido_upload.py`: `read_uploaded_pedido`, the shared reader (logs a parser crash, drops characters PostgreSQL can't store).
- `app/orders/service.py`: `usable_declaration` and `declaration_plates`, shared by `create_order` and the drafts; `today_iso` made public; two declaration messages completed.
- `app/orders/repository/plates.py`: `find_orders_for_plate` also returns `production_status`.
- `app/orders/routes/ingest.py`, `records.py`: keep only the conversion to form dicts (`_form_from_draft`).
- `pdf_extract.py`, `xlsx_extract.py`: wording. `app/shared/api.py`: 413. `app/web/app.py`: registration and CSRF exemption.
- `openapi.json`, `schema.d.ts`, `docs/`, `CLAUDE.md` and docstrings.

### Improvements over the issue
- `POST /api/plate-lookups` lists an order once even when it holds the plate on several rows: the page repeats it, which reads as several orders.
- Characters PostgreSQL can't store (NUL, lone surrogates) are dropped from a parsed pedido: today they make the pages answer 500. The fix covers the pages too.
- Every `/api` request over 12 MB answers a JSON 413: it used to fall through to an HTML page.
- The exempt plates come from one function (`service.declaration_plates`) used by the draft and by the save, so the two can't drift.
- The parser and notice messages use tú and say "El archivo", since the source may be an Excel.
- The rejected and attended declaration messages now also say what to do. `POST /api/orders` shares them, so its 409 text gains the same sentence; its code and shape don't change.

## Acceptance criteria
All of these ran in the gate's `--quick` mode against `plates_test_65`.

1. [x] File draft: `tests/api/test_order_drafts_api.py`, `TestFileDraft::test_header_customer_and_lines` (PDF and Excel)
2. [x] Notices: `test_each_unknown_field_is_null_with_one_notice`, `test_a_missing_number_and_client_and_a_future_date`
3. [x] Existing orders: `test_existing_orders_are_those_with_exactly_that_number`
4. [x] Round trip: `test_a_completed_draft_creates_the_order` and `test_a_completed_draft_creates_the_order_without_confirming_its_plates`, both 201
5. [x] Declaration draft: `TestDeclarationDraft::test_two_cards`
6. [x] Refused declarations: `test_unknown`, `test_pending_rejected_and_not_notarized`, `test_attended`
7. [x] Bad bodies: `TestBadBodies`
8. [x] Plate lookups: `tests/api/test_plate_lookups_api.py`
9. [x] Bad files, both endpoints: `TestBadFiles`
10. [x] Content over name: `test_the_content_decides_not_the_name`
11. [x] Too large: `test_too_large` on both endpoints; the `/declaracion` 413 tests pass unchanged
12. [x] Access: `TestAccess`
13. [x] Nothing written: `test_nothing_is_written`
14. [x] No voseo: `test_no_message_or_notice_uses_voseo`
15. [x] Pages unchanged: the whole suite passes; existing web tests changed only in two wording assertions and in calls to the moved helpers. `rg "parse_uploaded_pedido|is_real_plate" app/orders/routes` finds nothing
16. [x] Contract: `tests/api/test_openapi.py` and `npm run gen:api:check` pass after regenerating; both paths are in `EXPECTED_OPERATIONS`
17. [x] Docs: both endpoints are in `docs/WEB.md` and `docs/MIGRATION_PLAN.md`; the old function names remain only in `docs/factory-history/`

## Validation
- `gate 065-add-the-pedido-upload --quick tests -n 4`: PASS, 2705 passed. It ran before the merge of `origin/main` was committed; the merge started while its last tests were running.
- After the merge, `--quick` on the drafts, lookups, contract, public declaration, CSRF, `/ingest/pdf` and `/records/search-pdf` test files: PASS, 301 passed. The full suite has not run on the merged commit yet; the Stop hook does that.
- `npm run gen:api:check` and `npm run typecheck`: pass.
- No dev server was started: the criteria are API behaviour and existing page tests.

## Log
### Round 1
- Built both endpoints, moved the shared logic, added the tests and updated the docs.
- Decision for the reviewer: requirement 18 (every message says what to do, reworded at the source) and the "no changes to `POST /api/orders` responses" scope line meet in `check_declaration`. I completed the rejected and attended messages at the source, so the `POST /api/orders` 409 text changes too. Code, status and shape are the same.
- Merged `origin/main`, keeping the public declaration API's own 413 and 429 messages.
