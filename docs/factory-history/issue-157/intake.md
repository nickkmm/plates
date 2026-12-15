DECISION: ACCEPT
RISK: medium
SURFACES: security
RESCOPED: no

## Summary
- Issue #157 asks for a read-only JSON API and PDF endpoint for the cash summary (cuadre). It is the phase 4 step for the cash summary domain.
- The business rules are already in `app/cash_summary/service.py` (grouping, voided and annulled plates left out, the "SIN FORMA DE PAGO" bucket, plates without price). This PR exposes them and does not change them.
- The task also moves the two SQL queries on `plates`/`production_orders` into the orders domain and removes the `TODO(phase 4)`.
- Accepted as written. It fits in one PR, and the Next.js screen is left for a later task.

## Scope
Build:
- `GET /api/cash-summary?from=YYYY-MM-DD&to=YYYY-MM-DD` in `app/cash_summary/`, an `APIBlueprint` with Pydantic schemas, protected by `@permission_required("cash_summary.view")`. The response has:
  - the range (`from`, `to`)
  - the grand total
  - the total per payment method across the whole range, including the "SIN FORMA DE PAGO" bucket
  - the detail rows of today's report, grouped by order date and then payment method, with plate count, quantity, total, and a subtotal per day
  - the plates without a price that were left out of the total, as a count plus the affected order ids (and order numbers), so the screen can show "2 placas sin precio no están en el total. Ver pedidos"
- Money is serialized without losing precision. Follow the convention the pricing/inventory APIs already use for `Decimal`.
- `GET /api/cash-summary/pdf?from=&to=` returns `application/pdf` with the same content and the same file name as today's `/cuadre/pdf` (`cuadre_<from>_<to>.pdf`, as an attachment).
- Validation on both endpoints: dates must be `YYYY-MM-DD` and `from <= to`. Anything else gets a `400` with the standard `{"error": {"code", "message"}}` body, with the message in Spanish addressed as "tú". A missing `from`/`to` defaults to today (Bogota), the same as `/cuadre` does now.
- Move the two queries now in `build_cash_summary` behind a function of the orders domain (its repository/service), and have the cash summary service call it. Results must not change. Remove the `TODO(phase 4)` comment.
- Regenerate `openapi.json` and `frontend/src/lib/api/schema.d.ts`. Add API tests in `tests/api/` that port the expectations of `tests/web/test_cash_summary.py` and `tests/core/test_cash_summary.py`: totals, exclusions, plates without price, 400, 401 and 403. Update `docs/WEB.md` with the new endpoints.

Left out:
- The Next.js `/cuadre` screen (KPI cards, date presets), which is a separate task.
- Removing the Jinja `/cuadre` and `/cuadre/pdf` routes. They stay until the screen replaces them.
- Any change to the cuadre rules themselves, and new payment methods (phase 8).

## Why
The request is precise and the hard part, the aggregation rules, already exists and is tested in `app/cash_summary/service.py`. The API adds a thin layer on top, following the same pattern as `app/pricing/api.py` and `app/customers/api.py`, and the permission `cash_summary.view` already exists in `app/auth/permissions.py`. Risk is medium, not low: these are money totals, and the queries move across domains, so the ported tests have to show the numbers are unchanged. The work stays read-only, with no schema change.
