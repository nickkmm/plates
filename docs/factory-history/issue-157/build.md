STATUS: READY

# Build: Cash summary JSON API and PDF endpoint

## Summary
- Adds `GET /api/cash-summary` (JSON) and `GET /api/cash-summary/pdf` behind `cash_summary.view`, with `no-store`, 400 `invalid_filter` on a bad range and whole-peso money.
- The two cuadre SQL queries moved unchanged to `app/orders/repository/plates.py`, reached through `app/orders/service.py`; `app/cash_summary/service.py` has no SQL and no `TODO(phase 4)`.
- New pure helpers (`parse_date_range`, `totals_by_payment_method`, `missing_price_orders`, `InvalidDateRangeError`) with unit tests; API integration tests added.
- `openapi.json` and `schema.d.ts` regenerated; docs updated. Draft PR #248.

## Changes
- `app/orders/repository/plates.py`: `cash_summary_buckets(conn, *, desde, hasta, missing_label)` and `unpriced_plates(conn, *, desde, hasta)`, the two moved queries (same SQL). Re-exported in `app/orders/repository/__init__.py` (`__all__` too).
- `app/orders/service.py`: thin wrappers of the same names.
- `app/cash_summary/service.py`: `build_cash_summary` calls `orders_service`; adds the Spanish messages, `InvalidDateRangeError`, `parse_date_range` (blank = Bogota today, exact `YYYY-MM-DD` regex + `date.fromisoformat`, from > to rejected), `totals_by_payment_method` and `missing_price_orders`.
- `app/cash_summary/__init__.py`: docstring mentions api.py/schemas.py and the new `app.orders` dependency (`app.orders` never imports `app.cash_summary`).
- `app/cash_summary/schemas.py` (new): `CashSummaryQuery` (`from_` aliased `from`, `to`) and `CashSummaryOut` with its nested models.
- `app/cash_summary/api.py` (new): the `cash_summary_api` `APIBlueprint`, `after_request` no-store, both endpoints; `_pesos` rounds each Decimal half up; PDF sent as attachment `cuadre_<from>_<to>.pdf` with `nosniff`.
- `app/web/app.py`: `csrf.exempt` and `register_api` for the blueprint.
- `openapi.json`, `frontend/src/lib/api/schema.d.ts`: regenerated.
- `tests/api/test_openapi.py`: two entries in `EXPECTED_OPERATIONS`.
- `tests/api/test_cash_summary_api.py` (new), `tests/core/test_cash_summary.py` (new test classes appended; existing tests untouched, only the import block extended).
- `docs/WEB.md` ("Cash summary endpoints" block), `docs/DOMAINS.md` (cash summary section: no SQL, new helpers), `docs/ARCHITECTURE.md` (one sentence), `CLAUDE.md` (`app/cash_summary/` mentions the API). README's domain sentence lists no API files, so left as is.

## Acceptance criteria
1. [x] 200 JSON with exactly the six keys and integer money: `TestSummary::test_groups_by_order_date_then_payment_method` asserts the full body for `?from=2026-01-01&to=2026-01-02`; `test_money_is_whole_pesos_rounded_from_each_exact_value` checks rounding from each exact Decimal. Pass.
2. [x] Unpriced plate in no total, its order listed once, counted in `plate_count`; voided/annulled count nowhere: `test_unpriced_plate_is_in_no_total_and_listed_once_per_order`, `test_voided_and_annulled_plates_count_nowhere`. Pass.
3. [x] `SIN FORMA DE PAGO` in `days[].rows` and `totals_by_payment_method`: `test_no_payment_method_is_sin_forma_de_pago`. Pass.
4. [x] `?from=not-a-date`, `?to=2026-13-01`, `?from=2026-01-05&to=2026-01-01` answer 400 `invalid_filter` with the Spanish message on both URLs: `TestInvalidRange::test_bad_range_is_400` (6 cases). Pass.
5. [x] 401 `not_authenticated` without token and 403 `forbidden` for the production user on both, PDF 403 body not `%PDF`: `TestPermissions`. Pass.
6. [x] PDF 200, `application/pdf`, `%PDF`, `Content-Disposition: attachment; filename=cuadre_2026-06-01_2026-06-02.pdf`: `TestPdf::test_pdf_is_the_cuadre_attachment`, plus `test_pdf_file_name_matches_the_jinja_route` comparing with `/cuadre/pdf`. Pass.
7. [x] `Cache-Control: no-store` on every response: asserted in `_get`, `_assert_error`, the point-of-sale and PDF tests. Pass.
8. [x] `rg -n "TODO\(phase 4\)|cur.execute|FROM plates" app/cash_summary` prints nothing (exit 1).
9. [x] `tests/core/test_cash_summary.py` and `tests/web/test_cash_summary.py` existing tests pass unchanged (in the 90 passed below).
10. [x] `openapi.json` has both paths with query parameters `from` and `to` (checked in the generated JSON); `tests/api/test_openapi.py` passes; `npm run gen:api:check` prints "src/lib/api/schema.d.ts matches openapi.json." (exit 0).
11. [x] `docs/WEB.md` has the "Cash summary endpoints" block with both endpoints; `CLAUDE.md` mentions `app/cash_summary/`'s `api.py` and `/api/cash-summary`.

## Validation
- `factory/bin/gate 053-add-the-cash-summary --quick tests/api/test_cash_summary_api.py tests/core/test_cash_summary.py tests/web/test_cash_summary.py tests/api/test_openapi.py`: ruff pass, mypy pass (82 files), 90 passed. QUICK: PASS.
- `ruff check` on the changed app and test files: pass.
- `cd frontend && npm run gen:api && npm run gen:api:check && npm run typecheck`: pass.
- No UI change, so no browser check or ux-audit (out of scope per spec).

## Log
### Round 1
Implemented the spec: moved the two queries to the orders domain, added the service helpers, schemas, API blueprint and its registration, regenerated the contract and typed client, added API and unit tests, updated docs. Commits a6ebe6e, 40cf021, 318f407 pushed to `factory/053-add-the-cash-summary`; draft PR https://github.com/nickkmm/plates/pull/248.
