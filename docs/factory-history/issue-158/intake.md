DECISION: ACCEPT
RISK: medium
SURFACES: ui
RESCOPED: yes

## Summary
- Accepted: build the cash summary screen at `/cash-summary` in Next, on top of the cash summary API from #157 (merged in PR #248), and retire the Jinja `/cuadre`.
- One small adjustment: the issue links the missing-price notice to "`/orders` filtered", but there is no `/orders` screen yet (Pedidos is still the Flask `/records`, with no missing-price filter). The notice should open the affected orders instead.
- Read-only report, no schema change and no money rule change. Rated medium because it deletes a daily-use screen and changes nginx routing for it.

## Scope
Build `/cash-summary` (route in `frontend/src/app/(app)/`, screen in `frontend/src/features/cash-summary/`), protected by `cash_summary.view`, reading `GET /api/cash-summary` and `GET /api/cash-summary/pdf` with `from`/`to`:

- **Range**: presets *Hoy* (default), *Ayer*, *Esta semana*, *Este mes* and a custom range, kept in the URL (`nuqs`) so a reload or shared link gives the same range. An invalid range from the API (400) shows one top banner.
- **KPI cards**: the range total and one card per payment method, as stored (`EFECTIVO`, ..., `SIN FORMA DE PAGO`), in COP via `src/lib/format.ts`. The total has the tooltip "No incluye placas anuladas". No intro paragraph.
- **Missing-price notice**: when there are plates without a price, "<n> placas sin precio no están en el total. Ver pedidos" with a real singular ("1 placa sin precio no está en el total"). Since no filtered `/orders` screen exists yet, "Ver pedidos" opens the affected orders. Today's page lists each order number and plate type, with a link to its `/records/<id>` detail, and that list must keep working (for example in a popover or an expandable section). A filtered Pedidos link is a follow-up for when Pedidos moves to Next.
- **Detail table**: per day, one row per payment method (Placas, Cantidad, Total) and the day subtotal, as on today's page. Empty range: one line ("Sin pedidos en estas fechas" or similar) plus the next action.
- **Descargar PDF**: downloads the API PDF for the same range.
- **Command palette**: "Cuadre de hoy" goes to `/cash-summary` (today), no longer legacy.
- **Switch over**: add `deploy/nginx/routes/cash-summary.conf` (same pattern as `production.conf`). `/cash-summary` goes to the front, `/cuadre` answers 301 to `/cash-summary` (map `desde`/`hasta` to the new range params if present), and `/cuadre/pdf` answers 301 to the API PDF with the same range. Flip the `cuadre` nav entry to `/cash-summary` with `legacy: false`, and keep the Flask landing (`app/web/navigation.py`) pointing at the new URL. Then delete `cash_summary.html`, `app/cash_summary/routes.py`, its blueprint registration and its `tests/web/` tests. `service.py` stays, because the API uses it.
- **States, tests, review**: loading/error routes, light and dark mode, the Playwright tests from the acceptance criteria (Ayer updates URL and totals, PDF downloads, singular notice), Storybook states, and the PR's "Review checklist" and improvements sections as the issue describes.

Left out: charts or new KPIs; any change to the API, the totals rules or the PDF layout; a missing-price filter on Pedidos.

## Why
The API this screen needs is done (#157, job 053 merged as PR #248), and `frontend/src/features/shell/nav.ts` and `command-palette.tsx` already have the legacy `/cuadre` entries to flip, following the same pattern as the production board (`deploy/nginx/routes/production.conf`). The current page (`app/web/templates/cash_summary.html`, `app/cash_summary/routes.py`) is a small read-only report, so it fits in one PR. The only gap is the missing `/orders` target, and today's per-order links answer it.

## Questions
