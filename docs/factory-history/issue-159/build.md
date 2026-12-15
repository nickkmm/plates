STATUS: READY

# Build: Staff declarations review API

## Summary
- Adds `GET /api/declarations`, `GET /api/declarations/{id}` and `PATCH /api/declarations/{id}` (approve, reject, notarized mark/undo), behind `declarations.review` only.
- Moves the flag explanations, the list card summary, the reason filter parsing and the notarized rule from `routes.py` into `service.py`; the Jinja pages call them and behave as before.
- Adds a one-query stage count and a batch order lookup for the list.
- Regenerates `openapi.json` and the frontend client; documents the endpoints in `docs/WEB.md`. Draft PR #251.

## Changes
- `app/declarations/service.py`: new "staff review screen" section: `STAGE_FILTERS` / `STAGE_ALL`, `REASON_FILTERS` / `parse_reason_filter` (aliases `perdida`/`deterioro`, None for unknown), `declarant_data`, `CardSummary` / `ReasonCount` / `summarize_cards`, `flag_details` (moved unchanged with `_card_line`, `_name_key`, `_fmt_date`) and `set_notarized` (same two Spanish messages, returns whether it wrote, keeps the first stamp).
- `app/declarations/routes.py`: drops the moved bodies. `_summarize` is a thin formatter over `summarize_cards`, the notarized flow is `_notarized_action` calling `set_notarized`, and the detail calls `decl.flag_details`. Same logging and redirects as before.
- `app/declarations/repository.py`: `count_declarations_by_stage`, one `count(*) FILTER (WHERE ...)` query built from `_STAGE_SQL`.
- `app/production/repository.py`: `ProductionOrderRef` and `production_order_refs`, which returns the order number and status of several orders in one query.
- `app/declarations/schemas.py`: query, list, detail and the three PATCH body models (`DeclarationApprove`, `DeclarationReject`, `DeclarationNotarized`, strict + forbid).
- `app/declarations/api.py`: the three routes, the detail builder, hand validation of the body (`invalid_body`, `invalid_fields` for the note), 404 before the service, 409 `review_conflict` / `notarization_conflict`, the same log lines as the Jinja routes, and a new module docstring. The PATCH body is declared as a `oneOf` of the three models.
- `app/web/app.py`: updated the blueprint comment. `openapi.json` and `frontend/src/lib/api/schema.d.ts`: regenerated.
- Tests: `tests/api/test_declarations_api.py` (review list, detail, approve, reject, already reviewed, notarized, errors and auth), `tests/api/test_openapi.py` (three operations, PATCH 400 as `FieldErrorResponse`), `tests/core/test_declarations.py` (summary, reason filter, `set_notarized`), `tests/core/db/test_declarations.py` (stage counts).
- Docs: `docs/WEB.md` "Declaration review endpoints" table, `docs/ARCHITECTURE.md`, `CLAUDE.md` `app/declarations/` line.

## Acceptance criteria
1. [x] List with default stage, six counts, `stage=all`, `stage=bogus` 400, `reason=loss`: `TestReviewList` passes (default stage with every count, each stage, all, reason loss/perdida/PÉRDIDA, deterioration, search, invalid filters, item shape, attended_order, one order lookup).
2. [x] Detail shape, `flag_details` only while pending, null URLs for unstored files, `pdf_url` only when approved, 404: `TestReviewDetail` passes.
3. [x] Approve a clean declaration sets customer and ownership card. Another owner's card is a 409 `review_conflict` that changes nothing, and succeeds with `reassign_card_ids`: `TestReviewApprove` passes.
4. [x] Reject with a note, a blank/missing note is 400 `invalid_fields` with `fields.note`, and an already reviewed declaration is a 409: `TestReviewReject` and `TestAlreadyReviewed` pass.
5. [x] Mark, the second mark keeps the first stamp, undo, undo after attended 409, not eligible 409 `notarization_conflict`: `TestReviewNotarized` passes.
6. [x] Every `invalid_body` case (both or neither key, unknown key, `pending_review`, wrong types, keys not allowed with `notarized`/`rejected`, non-JSON) and 403 `missing_requested_with`: `TestReviewErrors` passes.
7. [x] 401 without a token and 403 for `production` on all three endpoints, `Cache-Control: no-store` (checked by `_assert_error` and `_ok`): `TestReviewErrors` passes.
8. [x] `tests/web/test_declarations.py` passes with no edit to that file (not in the diff).
9. [x] `python -m app.openapi_export --check` exits 0, `npm run gen:api:check` prints "schema.d.ts matches openapi.json.", and `tests/api/test_openapi.py` lists the three operations and passes.
10. [x] `grep -n "_flag_details\|_set_notarized" app/declarations/routes.py` prints nothing.
11. [x] `docs/WEB.md` has "Declaration review endpoints" with the three operations, bodies and 400/401/403/404/409 codes. `CLAUDE.md` mentions the review list, detail and PATCH under `app/declarations/`.

## Validation
- `factory/bin/gate 054-add-the-staff-declarations --quick tests/api/test_declarations_api.py tests/api/test_openapi.py tests/web/test_declarations.py tests/core/test_declarations.py tests/core/db/test_declarations.py -n auto -q`: PASS (ruff, mypy, pytest against the job database, no skips).
- `python -m app.openapi_export --check`: exit 0.
- `cd frontend && npm run gen:api && npm run gen:api:check && npm run typecheck`: pass.
- No UI change in this job, so I didn't check a page or run a design audit.

## Log
### Round 1
- Implemented spec.md in three commits: the service refactor, then the API with its contract and tests, then the docs. Pushed and opened draft PR #251.
- The gate's quick run passed on the first try. The full `checks.sh` is left to the Stop hook.
