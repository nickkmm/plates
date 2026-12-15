# Cash summary JSON API and PDF endpoint

> Issue #157: Add the cash summary API and its PDF

## Summary
- Add `GET /api/cash-summary` and `GET /api/cash-summary/pdf` in a new `app/cash_summary/api.py` (an `APIBlueprint`), protected by `cash_summary.view`. They reuse the existing rules in `app/cash_summary/service.py` and do not change them.
- The JSON gives the range, the grand total, the total per payment method, the per-day detail and the plates without price (count plus the affected orders). The PDF is byte-for-byte the same renderer and file name as `/cuadre/pdf`.
- The two SQL queries on `plates`/`production_orders` move out of the cash summary service into the orders domain. The cash summary service calls them through `app/orders/service.py`, and the `TODO(phase 4)` is removed.
- Regenerate `openapi.json` and `frontend/src/lib/api/schema.d.ts`, add `tests/api/test_cash_summary_api.py`, and document the endpoints in `docs/WEB.md`.
- Out of scope: the Next.js `/cuadre` screen and any change to the Jinja `/cuadre` routes.

## Context
- **Today's report.** `app/cash_summary/routes.py` (plain Flask blueprint) serves `GET /cuadre` and `GET /cuadre/pdf` with the `desde`/`hasta` query params. A blank param defaults to today in Bogota (`app.web.helpers.today_iso`), and an invalid date or `desde > hasta` answers 400. The PDF goes out as `Content-Disposition: attachment; filename=cuadre_<desde>_<hasta>.pdf`. These routes stay as they are.
- **Rules.** `app/cash_summary/service.py`:
  - `build_cash_summary(conn, *, desde, hasta) -> CashSummary` raises `ValueError` when `desde > hasta` and runs two SQL queries directly on `plates` and `production_orders`, behind a `TODO(phase 4)`:
    - grouped totals per `(order_date, COALESCE(payment_method, 'SIN FORMA DE PAGO'))`, leaving out `is_voided` and `is_plate_annulled` plates;
    - the unpriced plates (`unit_price IS NULL`) as `order_id`, `order_number` and `plate_type`, ordered by `order_date, order_number, p.id`.
  - The function then builds the `CashSummaryDay`/`CashSummaryRow` dataclasses (`payment_method`, `n_plates`, `total_qty`, `total`), the day `subtotal`, the `grand_total` and `missing_price: list[MissingPriceWarning]`. Money stays `Decimal` throughout.
  - `render_cash_summary_pdf(summary, *, desde, hasta) -> bytes` draws the PDF.
- **Orders domain.** `app/orders/repository/` (`orders.py`, `plates.py`, with every public name re-exported explicitly in `__init__.py`) owns the SQL on those tables. `app/orders/service.py` is the domain's service, imported elsewhere as `from app.orders import service` style modules. `app/orders/__init__.py` and `app/cash_summary/__init__.py` carry a "Dependency rule" docstring. The cash summary one currently says it imports only `app.shared` and `app.auth`.
- **API pattern to copy.** `docs/WEB.md`, "API" and "Domain API pattern":
  - `app/pricing/api.py` and `app/production/api.py` show a thin `APIBlueprint` with an `after_request` that sets `Cache-Control: no-store` and `responses={...}` using `ErrorResponse` from `app/shared/api.py`.
  - `error_response(status, code, message)` builds error bodies. Query models live in `schemas.py` with plain optional string fields; `ProductionOrderQuery` is one.
  - In production, bad filters raise `service.InvalidFilterError` (a `ValueError` with the Spanish message), and the API maps it to 400 `invalid_filter`.
  - Money: `app/pricing/api.py` `_price_out` serializes a `Decimal` as whole pesos with `int(value.quantize(Decimal(1), ROUND_HALF_UP))`.
  - Binary downloads: `app/declarations/api.py` has `_file(...)` (the binary 200 in the contract) and `_attachment(...)` (`send_file` as an attachment with `X-Content-Type-Options: nosniff`).
- **Registration.** `app/web/app.py` does `csrf.exempt(<bp>)` and `app.register_api(<bp>)` for each API blueprint. The permission `cash_summary.view` already exists in `app/auth/permissions.py`. Bogota today comes from `app.shared.timezones.BOGOTA_TZ`: `datetime.now(BOGOTA_TZ).date()`, as `app/production/service.py` does.
- **Contract and tests.**
  - `tests/api/test_openapi.py` has `EXPECTED_OPERATIONS`, `openapi.json` is written by `python -m app.openapi_export`, and `frontend/` `npm run gen:api` regenerates `src/lib/api/schema.d.ts`.
  - `tests/api/conftest.py` and `tests/api/_helpers.py` (`api_login`) are the API fixtures. `tests/api/test_production_api.py` shows logging in as the admin, point-of-sale and production test users from `tests/conftest.py`.
  - The expectations to port are in `tests/web/test_cash_summary.py` and `tests/core/test_cash_summary.py`.

## Requirements
1. **Orders domain owns the queries.**
   - Move the two SQL statements in `build_cash_summary` unchanged (same `SELECT`, `WHERE`, `GROUP BY`, `ORDER BY`) into `app/orders/repository/plates.py` as two functions: one returns the grouped rows and takes the missing-payment-method label as a parameter, the other returns the unpriced plates. Re-export both in `app/orders/repository/__init__.py` (`__all__` included).
   - Expose both through `app/orders/service.py` with thin wrappers.
   - `app/cash_summary/service.py` calls those `app.orders.service` functions and contains no SQL. Remove the `TODO(phase 4)` comment.
   - `build_cash_summary`'s signature, return value and the `desde > hasta` `ValueError` stay identical.
2. **Dependency docstrings.** Update `app/cash_summary/__init__.py` (it now imports `app.orders`) and, if needed, `app/orders/__init__.py`, so the dependency rule stays true. `app.orders` must not import `app.cash_summary`.
3. **New service helpers in `app/cash_summary/service.py`.** Keep them pure where possible and keep money as `Decimal`:
   - `InvalidDateRangeError(ValueError)`, carrying the Spanish message.
   - A range parser that takes the raw `from`/`to` strings and returns `(date, date)`:
     - blank or missing means today in Bogota (`BOGOTA_TZ`);
     - anything that `date.fromisoformat` rejects, or that is not exactly `YYYY-MM-DD`, raises `InvalidDateRangeError` naming the bad field;
     - `from > to` raises `InvalidDateRangeError`.

     Messages are Spanish, use tú, and say what happened and what to do. Examples: "La fecha inicial no es válida. Usa el formato AAAA-MM-DD." and "La fecha inicial no puede ser posterior a la final. Cambia una de las dos e intenta de nuevo."
   - A function that returns the total per payment method across the whole range from a `CashSummary`: one entry per payment method present, `SIN FORMA DE PAGO` included, ordered by payment method name.
   - A function that returns the distinct orders behind `missing_price` (`order_id`, `order_number`), in the order they first appear.
4. **Schemas** in a new `app/cash_summary/schemas.py`:
   - `CashSummaryQuery`, with optional string `from` and `to`. Use a Pydantic alias because `from` is a Python keyword. The contract's query parameter names must be exactly `from` and `to`.
   - The response model `CashSummaryOut` serializes to:
     ```
     {"from": "YYYY-MM-DD", "to": "YYYY-MM-DD", "total": int,
      "totals_by_payment_method": [{"payment_method": str, "total": int}],
      "days": [{"order_date": "YYYY-MM-DD", "subtotal": int,
                "rows": [{"payment_method": str, "plate_count": int, "quantity": int, "total": int}]}],
      "missing_price": {"plate_count": int, "orders": [{"id": int, "order_number": str}]}}
     ```
     The contract (`openapi.json`) must show the property names `from`/`to`.
   - Every money value is whole pesos: an `int` rounded half up from its exact `Decimal`, the same formula as `app/pricing/api.py` `_price_out`. Each value (row total, day subtotal, method total, grand total) is rounded from its own exact `Decimal`, never summed from rounded values.
5. **Endpoints** in a new `app/cash_summary/api.py`: `APIBlueprint("cash_summary_api", __name__, url_prefix="/api/cash-summary", abp_tags=[Tag(name="cash_summary")])` with a module docstring in the style of `app/pricing/api.py`.
   - `GET /api/cash-summary` takes `query: CashSummaryQuery`, parses the range with the service parser, calls `build_cash_summary` and the helpers from requirement 3, and answers 200 `CashSummaryOut` as JSON (`model_dump(mode="json", by_alias=True)`).
   - `GET /api/cash-summary/pdf` takes the same query and answers 200 `application/pdf` with the bytes of `render_cash_summary_pdf(summary, desde=..., hasta=...)`. It is sent as an attachment named `cuadre_<from>_<to>.pdf`, the same name as `/cuadre/pdf`, with `X-Content-Type-Options: nosniff`. Follow `app/declarations/api.py` `_attachment`/`_file` for the response and its contract entry.
   - Both endpoints:
     - are decorated with `@permission_required("cash_summary.view")`;
     - answer 400 `{"error": {"code": "invalid_filter", "message": <Spanish message>}}` on `InvalidDateRangeError`, before any PDF work;
     - answer 401/403 through the existing shared handling;
     - list `200`, `400`, `401` and `403` with `ErrorResponse` in `responses={...}`;
     - send `Cache-Control: no-store` via the blueprint's `after_request`.
6. **Registration.** In `app/web/app.py`, `csrf.exempt(cash_summary_api_bp)` and `app.register_api(cash_summary_api_bp)`, next to the other API blueprints.
7. **Contract.** Regenerate `openapi.json` (`python -m app.openapi_export`) and `frontend/src/lib/api/schema.d.ts` (`cd frontend && npm run gen:api`), and commit both. Add `"/api/cash-summary": {"get"}` and `"/api/cash-summary/pdf": {"get"}` to `EXPECTED_OPERATIONS` in `tests/api/test_openapi.py`.
8. **API tests.** Add `tests/api/test_cash_summary_api.py` (database tests, style of `tests/api/test_production_api.py`). It ports the expectations of `tests/web/test_cash_summary.py` and `tests/core/test_cash_summary.py` to the API:
   - grouping by order date and then payment method, with day subtotals and the grand total;
   - the `SIN FORMA DE PAGO` bucket;
   - voided and annulled plates excluded;
   - an unpriced plate is left out of every total and shows in `missing_price` with its order id and number;
   - totals per payment method across several days;
   - a missing `from`/`to` defaults to today;
   - 400 `invalid_filter` for a malformed `from`, a malformed `to` and `from > to`, on both endpoints;
   - a 401 without a token and a 403 for the production user, on both endpoints;
   - 200 for the admin and point-of-sale users;
   - the PDF's content type, `%PDF` magic bytes, attachment disposition and exact file name `cuadre_<from>_<to>.pdf`;
   - `Cache-Control: no-store`.
9. **Unit tests** for the new pure helpers (range parser, totals per payment method, missing-price orders) in `tests/core/test_cash_summary.py`. The existing tests there and in `tests/web/test_cash_summary.py` must still pass unchanged, which shows the moved queries give the same results.
10. **Docs.**
    - `docs/WEB.md`: add a "Cash summary endpoints" block in the "API" section, in the same format as "Customers endpoints" (permission, no-store, a table of method, path and answers with every status and error code).
    - `CLAUDE.md`: the `app/cash_summary/` bullet mentions the JSON API (`api.py`, `/api/cash-summary`, models in `schemas.py`).
    - `README.md`: update the domain sentence near line 87 only if it lists API files per domain.

## Acceptance criteria
1. `GET /api/cash-summary?from=2026-01-01&to=2026-01-02` as the admin answers 200 JSON with exactly the keys `from`, `to`, `total`, `totals_by_payment_method`, `days` and `missing_price`, and integer money values matching the seeded plates. Verify: `tests/api/test_cash_summary_api.py` passes.
2. A plate with `unit_price` NULL in range adds 0 to every total, and its order appears once in `missing_price.orders` with `missing_price.plate_count` counting it. Voided and annulled plates are in no total and no count. Verify: the corresponding tests in `tests/api/test_cash_summary_api.py`.
3. An order with no payment method appears under `"payment_method": "SIN FORMA DE PAGO"` in both `days[].rows` and `totals_by_payment_method`. Verify: API test.
4. `?from=not-a-date`, `?to=2026-13-01` and `?from=2026-01-05&to=2026-01-01` each answer 400 with `error.code == "invalid_filter"` and a Spanish message, on both `/api/cash-summary` and `/api/cash-summary/pdf`. Verify: API tests.
5. With no token, both endpoints answer 401 `not_authenticated`. As the production test user, both answer 403 `forbidden`, and the PDF 403 body is not a PDF. Verify: API tests.
6. `GET /api/cash-summary/pdf?from=2026-06-01&to=2026-06-02` answers 200 with `Content-Type: application/pdf`, a body starting `%PDF`, and a `Content-Disposition` that is an attachment with file name `cuadre_2026-06-01_2026-06-02.pdf`. Verify: API test.
7. Every response from both endpoints carries `Cache-Control: no-store`. Verify: API test.
8. `app/cash_summary/service.py` contains no SQL and no `TODO(phase 4)`. Verify: `rg -n "TODO\(phase 4\)|cur.execute|FROM plates" app/cash_summary` prints nothing.
9. The existing `tests/core/test_cash_summary.py` and `tests/web/test_cash_summary.py` tests pass without edits to their existing assertions.
10. `openapi.json` contains `/api/cash-summary` and `/api/cash-summary/pdf` with query parameters named `from` and `to`. `tests/api/test_openapi.py` passes, and `cd frontend && npm run gen:api:check` exits 0.
11. `docs/WEB.md` has a "Cash summary endpoints" block listing both endpoints, and `CLAUDE.md` mentions `app/cash_summary/api.py`. Verify: `rg -n "api/cash-summary" docs/WEB.md CLAUDE.md`.

## Out of scope
- The Next.js `/cuadre` screen, KPI cards, date presets, or any `frontend/` change other than the regenerated `schema.d.ts`.
- Removing or changing the Jinja `/cuadre` and `/cuadre/pdf` routes, their `desde`/`hasta` params, their messages or the `cash_summary.html` template.
- Any change to the cuadre rules (grouping, exclusions, the `SIN FORMA DE PAGO` label, the missing-price rule) or to the PDF's content or layout.
- New payment methods (phase 8), schema changes or migrations.
- Adding plate counts, quantities or plate types to `totals_by_payment_method` or `missing_price` beyond the shape in requirement 4.
- Pagination, caching or new permissions.
- Editing `factory/checks.sh` or `factory/config.json`.

## Assumptions
- **Money is whole pesos (`int`, rounded half up)**, not decimal strings. Intake asked to follow the pricing API's `Decimal` convention, and the HTML and PDF already show 0 decimals. The rounding happens only at serialization, from the exact `Decimal`.
- **The 400 code is `invalid_filter`** for both a bad format and `from > to`. It matches the production and customers APIs' query-filter errors.
- **The API messages are new tú-form texts**, not the Jinja route's messages. The issue requires the UX copy rules, and the Jinja route stays untouched.
- **A blank or missing `from`/`to` defaults to today (Bogota)** independently for each param. This mirrors `/cuadre`, as intake requires.
- **`missing_price` gives `plate_count` plus distinct `orders` (`id`, `order_number`)**, not per-plate rows. That is enough for "2 placas sin precio no están en el total. Ver pedidos", which is what the issue names.
- **`totals_by_payment_method` is ordered by payment method name**, the same order the per-day rows already use.
- **The moved queries live in `app/orders/repository/plates.py` and are reached through `app/orders/service.py`.** The convention is that a domain calls another domain's `service`, and the orders repository owns the `plates` SQL.
