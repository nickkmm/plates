ESCALATE

## Summary
- Issue #157 adds read-only `GET /api/cash-summary` (JSON) and `GET /api/cash-summary/pdf`, both behind `cash_summary.view`, on top of the existing cuadre rules.
- The two cuadre SQL queries moved word for word from `app/cash_summary/service.py` to `app/orders/repository/plates.py`, and the service now reaches them through `app/orders/service.py`. The `TODO(phase 4)` is gone.
- Round 1 gate PASS (2409 tests), code and security reviews PASS with no findings, and all 11 acceptance criteria are met.
- The change stays inside intake's scope: no migration, dependency, env var, Docker or CI change.
- Escalated because the change touches the cash-reconciliation (cuadre) totals. In this project a person checks that before merging.

## Why
Every APPROVE condition holds: all criteria are met with tests, the final round is all PASS, and the change stays in scope. But the change moves the queries that compute the cuadre totals and adds new totals (per payment method, rounded to whole pesos). This project's rules say not to merge a change to the cuadre totals until a person has checked it, and every push to `main` deploys to production.

## Acceptance criteria
1. 200 JSON with the six keys and integer money: met. `TestSummary::test_groups_by_order_date_then_payment_method` asserts the whole body, and a rounding test checks the whole-peso values. Both pass in the gate run.
2. Unpriced plate left out of every total and listed once; voided and annulled plates counted nowhere: met (two dedicated API tests).
3. `SIN FORMA DE PAGO` appears in the rows and in `totals_by_payment_method`: met (API test).
4. Bad dates and `from > to` answer 400 `invalid_filter` on both URLs: met (6 parametrized cases). I checked `parse_date_range`: it enforces the exact YYYY-MM-DD regex, then `date.fromisoformat`, then rejects from > to. The messages use tú.
5. 401 without a token and 403 for the production user on both URLs: met (`TestPermissions`).
6. The PDF is an attachment named `cuadre_<from>_<to>.pdf`: met. A test compares the name with `/cuadre/pdf`.
7. `Cache-Control: no-store` on every response: met (blueprint `after_request`, asserted in the tests).
8. No SQL and no TODO in `app/cash_summary`: met. I ran `rg -n "TODO\(phase 4\)|cur.execute|FROM plates" app/cash_summary` and it printed nothing.
9. The existing cash summary core and web tests pass unchanged: met. I compared the diff and the moved SQL is identical, including the WHERE, GROUP BY and ORDER BY clauses.
10. `openapi.json` has both paths with `from`/`to`, and the contract test and `gen:api:check` pass: met (build.md, gate).
11. `docs/WEB.md` and `CLAUDE.md` document the endpoints: met (both are in the diff).

## For the human
Recommendation: merge

My checks found nothing wrong. The only reason this waits for you is the project rule on cuadre totals. Before merging, please confirm:
- The moved queries give the same numbers. Compare the removed SQL in `app/cash_summary/service.py` with `cash_summary_buckets` and `unpriced_plates` in `app/orders/repository/plates.py`. I found them identical.
- Money in the API is whole pesos, each value rounded half up from its own exact Decimal (`_pesos` in `app/cash_summary/api.py`). Rounding this way means the row totals may not add up exactly to the day subtotal or the grand total. Confirm that is acceptable for the coming `/cuadre` screen. Today's prices are whole pesos, so in practice nothing changes.
- `totals_by_payment_method` (in `app/cash_summary/service.py`) is a new total across the whole range. Check that it is the figure staff expect to reconcile against.
- Optionally, call `GET /api/cash-summary?from=...&to=...` on the local stack for a real day and compare it with `/cuadre` for the same range.

Files: `app/cash_summary/api.py`, `app/cash_summary/service.py`, `app/cash_summary/schemas.py`, `app/orders/repository/plates.py`, `app/orders/service.py`, `tests/api/test_cash_summary_api.py`, `docs/WEB.md`.

Minor note: `app/orders/repository/plates.py` has three blank lines before `cash_summary_buckets` (cosmetic).
