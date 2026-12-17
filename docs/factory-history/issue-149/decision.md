ESCALATE

## Summary
- Adds `GET`, `PATCH` and `DELETE` on `/api/plates` for the duplicates review, behind the existing `duplicates.review` permission.
- The edit, review mark and delete now live in `app/orders/service.py`; `/review` and the API share them.
- The gate passed (2927 tests), both reviews passed with no findings, and the PR's CI is green. I found no defect.
- Held for a person's check because it adds permission-guarded write routes, and one of them can change a plate's stored price.

## Why
All 16 acceptance criteria are met and the change stays inside intake's Scope. The project rules still ask for a person's check on changes to route permissions and prices. Merging also deploys to production.

## Acceptance criteria
I read the tests for 1 to 12. I also ran `tests/api/test_plates_api.py` and `tests/web/test_review.py` against the local Postgres: 72 passed, none skipped.

1. GET with order and collisions: met. `TestList`, plus my own separate check of a flagged plate against an unflagged one.
2. Voided plates and empty queue: met. `TestList`.
3. `400 invalid_filter`: met. `test_any_other_filter_is_400`.
4. Full and partial PATCH: met. `TestEdit`; my own check changed only `quantity`, and the number stayed and the flag cleared.
5. Void and `consumed`: met. `test_inventory_follows_the_quantity_and_the_void`.
6. Price and ownership card: met. Tests cover both, and the repository rules are unchanged in the diff.
7. `400 invalid_fields`, row unchanged: met. Every listed value is a test case; I also checked quantity `"5"` separately.
8. An old number never blocks, a new one is cleaned: met. Two tests in `TestEdit`.
9. Review mark changes only the flag: met. `TestReviewMark` compares every column.
10. `400 invalid_body`: met. `TestInvalidBody`.
11. DELETE, survivors and inventory: met. `TestDelete`.
12. Access, header and `404`: met. `TestAccess`.
13. Existing `/review` tests pass unmodified: met. `tests/web/test_review.py` is not in the diff and passed in my run; `tests/core/db/test_plates.py` passed in the gate.
14. `review.py` makes no direct repository writes: met. I read the file; it only reads `review_rows` from the repository.
15. Contract and typed client: met. `test_openapi.py` passed in the gate and CI's `frontend` job is green. The builder reports a clean `gen:api:check`.
16. Docs: met. The `WEB.md`, `DOMAINS.md`, `SIIGO_INTEGRATION.md` and `CLAUDE.md` text I read matches the code, and `ARCHITECTURE.md` and `DATABASE.md` are updated in the diff.

## For the human
Recommendation: don't merge yet

This is for the project rule, not for a known bug. Merge once you have confirmed these two points:

1. **Access.** Anyone with `duplicates.review` can edit or permanently delete any plate by id, flagged or not, including plates of delivered orders. `/review` already accepted any id, so this is not a new privilege, but it is now a documented API. The list also shows the customer name of colliding orders whose plates are not flagged, which `/review` does not. See `app/orders/plates_api.py`.
2. **Prices.** Changing a plate's type through PATCH retakes today's tariff, which can change the total of an old order. Voiding or deleting a plate also affects totals. These are the existing `/review` rules, reached through a new route. See `edit_plate`, `update_plate` and `delete_plate` in `app/orders/service.py`, and `_resnapshot_unit_price` in `app/orders/repository/plates.py`.

Good to know, none of it blocking:

- Two partial edits at the same moment are protected by a row lock (`lock_plate`), but no test covers it.
- The security review warned that a control character in a plate number could cause a 500 for a type without a format. That can't happen today: all seven plate types have a format, and I got a `400` with such numbers. It would matter only if a type were added without one.
- Nothing logs who edited or deleted a plate, as on `/review` today. An audit line would be a useful follow-up.
- There is no migration, dependency, environment variable or deploy change, and no screen uses the API yet.
