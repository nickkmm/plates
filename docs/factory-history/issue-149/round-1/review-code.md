VERDICT: PASS

## Summary
- Adds GET, PATCH and DELETE on `/api/plates` in `app/orders/plates_api.py`, behind `duplicates.review`, with no-store headers and CSRF exemption like the other API blueprints.
- The edit, review mark and delete writes now live in `app/orders/service.py` and the `/review` routes call them. `review.py` no longer calls the repository's update, resolve or delete, or `recalc_inventory`.
- PATCH validates every field before any write and reports all bad fields at once. It locks the row, and an old number that does not fit never blocks an edit to another field.
- Collisions are read in one query for the whole list. The contract, generated client, docs and tests are updated, and checks passed (2927 tests).

## Findings
None.

## Notes
- The row lock for concurrent partial edits is untested, which the build report admits. The lock query is simple and correct, so this is acceptable.
- `/review` still raises on a blank type or non-numeric quantity, as before. The spec keeps that out of scope.
