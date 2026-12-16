VERDICT: PASS

## Summary
- Adds GET /api/dashboard (new app/dashboard package, no SQL), with each block and KPI queried and sent only with its permission.
- New counts and latest-event reads live in the domains that own the data; the stock threshold and the shared overdue/stock reads follow the spec.
- Front end adds the Inicio screen, shell landing and nav changes, and the production status/overdue URL filters, with tests, stories, e2e and docs.
- checks.sh passed on this commit (2733 tests); openapi.json and schema.d.ts are regenerated.

## Findings
None.

## Notes
- Attention and activity links use /declaraciones, /records/<id> and /review, the paths that exist in this base. PRs #255 and #257 move some of these, so whichever merges second will need to update them.
- count_possible_duplicates joins production_orders like review_rows does, so the two counts should stay in step.
