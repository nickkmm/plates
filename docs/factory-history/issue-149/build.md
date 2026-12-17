STATUS: READY

# Build: Plates API for the duplicates review

## Summary
- New `/api/plates` endpoints, behind `duplicates.review`: list the flagged plates with the ones they collide with, edit, set or clear the flag, delete.
- `/review` and the API share one edit write, one review mark and one delete function in `app/orders/service.py`.
- Bad input answers a Spanish `400` and writes nothing; an old number that is not being changed never blocks an edit.
- 152 targeted tests pass, with `tests/web/test_review.py` unmodified.
- The row lock for two simultaneous edits is in place but has no test.

## Changes
- `app/orders/plates_api.py` (new): the three endpoints. Registered and CSRF-exempted in `app/web/app.py`.
- `app/orders/service.py`: `review_plates`, `review_plate`, `update_plate` (the one edit write), `edit_plate` (the PATCH's checks, then `update_plate`), `mark_plate`, `delete_plate`, `PlateNotFoundError`.
- `app/orders/repository/plates.py`: `review_rows` returns more columns and breaks ties by id; new `review_row`, `colliding_plates` and `lock_plate`; `resolve_plate` is replaced by `set_possible_duplicate`. The rules of `update_plate` and `delete_plate` are untouched.
- `app/orders/routes/review.py`: the three actions call the service; an unknown plate still redirects.
- `app/orders/schemas.py`: the API models.
- `openapi.json` and `frontend/src/lib/api/schema.d.ts`: regenerated.
- Tests: new `tests/api/test_plates_api.py`; `tests/api/test_openapi.py` lists the paths and checks the bodies; `tests/core/db/test_plates.py` follows the `set_possible_duplicate` rename.
- Docs: `WEB.md`, `DOMAINS.md`, `DATABASE.md`, `ARCHITECTURE.md`, `SIIGO_INTEGRATION.md` 5.7, `CLAUDE.md` and the module docstrings.

## Improvements over the issue and the docs
- **PATCH reports every bad field at once**, not only the first: the review screen can mark them all in one go.
- **The contract's `PlateEdit` has no null defaults**, so the generated client sees every field as optional. With the defaults, the client required all four and a partial edit would not type-check.
- **The repository's `resolve_plate` became `set_possible_duplicate`**, which also sets the flag back and says whether the plate exists, so undoing a resolve needs no second function.
- **An unknown `plate_id` on `/review` no longer runs a pointless inventory recalculation**; it still redirects to the queue.

## Acceptance criteria
Criteria 1 to 12 are tests in `tests/api/test_plates_api.py`, run against the local Postgres with none skipped.

1. [x] Flagged plate, order and collisions: `TestList::test_flagged_plate_with_its_order_and_the_plate_it_collides_with`, `test_a_flagged_pair_of_one_order_list_each_other`
2. [x] Voided plates and the empty queue: `TestList::test_voided_plates_are_listed_but_never_a_collision`, `test_empty_queue`
3. [x] `400 invalid_filter`: `TestList::test_any_other_filter_is_400`
4. [x] Full and partial PATCH: `TestEdit::test_saves_the_fields_clears_the_flag_and_answers_the_item`, `test_omitted_fields_keep_their_value`
5. [x] Void, and `consumed` from 5 to 20: `TestEdit::test_inventory_follows_the_quantity_and_the_void`
6. [x] Price and ownership card: `TestEdit::test_the_price_is_retaken_only_when_the_type_changes`, `test_the_ownership_card_follows_the_number`
7. [x] `400 invalid_fields` for every listed value, row unchanged: `TestEdit::test_a_bad_field_is_400_and_writes_nothing`
8. [x] Old number never blocks; `abc 123` is stored as `ABC123`: `TestEdit::test_an_old_number_that_does_not_fit_never_blocks`, `test_a_new_number_is_stored_clean`
9. [x] Review mark changes only the flag, both ways: `TestReviewMark`
10. [x] `400 invalid_body`: `TestInvalidBody`
11. [x] DELETE, survivors and inventory: `TestDelete`
12. [x] Access, header and `404`: `TestAccess`
13. [x] `tests/web/test_review.py` and `tests/core/db/test_plates.py` pass; `git diff origin/main -- tests/web/test_review.py` is empty. `TestJinjaReview` covers the number that doesn't fit and the unknown plate.
14. [x] `grep -nE "resolve_plate|recalc_inventory|orders_repository" app/orders/routes/review.py` shows only the import and `review_rows`; its `update_plate` and `delete_plate` calls are the service's.
15. [x] `tests/api/test_openapi.py` passes and `npm run gen:api:check` reports "schema.d.ts matches openapi.json".
16. [x] Docs updated as listed under Changes.

## Validation
- `gate 067-add-the-plates-api --quick tests/api/test_plates_api.py tests/api/test_openapi.py tests/web/test_review.py tests/core/db/test_plates.py`: PASS (ruff, mypy, 152 passed).
- An earlier `--quick` run that also named `test_orders_api.py`, `test_orders_edit_api.py`, `test_records.py`, `test_csrf.py` and `tests/web/test_permissions.py`: PASS. After it, only the `PlateEdit` contract schema, its test and the generated files changed.
- `npm run gen:api:check` and `npm run typecheck` in `frontend/`: pass.
- No page was checked in a browser: no screen changes.
- Not tested: two concurrent partial edits. `clean_db` pins every request to one connection, so the suite can't run them side by side.

## Log
### Round 1
Built the spec from scratch: API, shared service functions, tests, contract and docs.
