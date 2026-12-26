ESCALATE

## Summary
With `SIIGO_TRANSFERS_ENABLED` on, saving an order takes the next number from a counter in the same transaction. The flag stays off, so production keeps typed numbers after the merge. Nothing calls Siigo.

## Why
All 13 acceptance criteria are met, CI passed on the final commit and the four reviews passed with no findings. It is held for a person because it adds a migration, which the deploy runs in production, and because the numbering has to match how accounting continues the NTs.

## Acceptance criteria
"Rerun" means I ran the tests again on the final commit, after `main` was merged in (100 passed).
1. Consecutive numbers for simultaneous saves: met. Rerun, two real connections.
2. A rollback consumes no number: met. Rerun.
3. No counter gives 409 and saves nothing: met. Rerun.
4. A missing or repeated number gets the next one: met. Rerun.
5. `replace` and ALISTAMIENTO are 400 and take no number: met. Rerun.
6. Repeated plates still ask; declaration and customer pedido are linked: met. Rerun.
7. Flag off behaves as before, and a missing number is 400: met. Existing create and draft tests are unedited and pass in CI; the new test was rerun.
8. Drafts ask for no number: met. Rerun.
9. Settings endpoint, 401 and 403: met. Rerun.
10. Cutover refusals: met. Rerun.
11. Playwright flow with the flag on: met, from local runs before `main` was merged in. CI doesn't run Playwright.
12. Front-end tests: met. CI.
13. Same schema from `init.sql` and the migrations, counter empty: met. Rerun.

## For the human
Recommendation: don't merge yet

No known bug blocks it. Check these first:

1. **Migration `0030_order_number_counter.sql`:** it only creates one empty table. The deploy applies it.
2. **The command is `python -m app.orders.cutover`**, not `app.siigo.cutover` as the issue says, because `siigo` can't read orders. Is that fine?
3. **Highest number:** the cutover refuses an N below the highest run of 1 to 6 digits in any stored order number. One mistyped old number, such as `99999`, would block the real N until that order is corrected. Look at the highest numbers in production before the cutover day.

After the merge, the point of sale makes one more request (`GET /api/orders/settings`) before it opens, also with the flag off. If it fails, the screen shows an error with *Reintentar* and no form.

Minor, not fixed: if the flag is turned off while a tab is open, the refused save probably loses the keyboard focus. The old docstring of `create_order` doesn't mention the two new refusals; `docs/DOMAINS.md` does.

Files to look at: `app/orders/service.py` (`create_order`, `_with_assigned_number`), `app/orders/cutover.py`, `app/migrations/0030_order_number_counter.sql`.
