DECISION: ACCEPT
RISK: medium
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted: move the inventory screen (`/inventory`) and the Alistamiento form to two JSON endpoints and a Next screen, then delete the Jinja page.
- The customers pilot (#130 and #131) already set the pattern: an `APIBlueprint`, a `deploy/nginx/routes/*.conf` file, a feature in `frontend/src/features/` and a Playwright spec. Inventory is smaller than customers.
- The stock numbers stay exactly as `app/inventory/repository.py` computes them today. The issue adds no new inventory rule.
- The API gets stricter input checks than today's form, which answers 500 on bad input.
- I found no merged work for #132 in the repo (pricing is still on Jinja). Inventory shares no code with it, so this can go ahead. The PR may need a rebase on `openapi.json`, `schema.d.ts` and `nav.ts` if #132 lands first.

## Scope
**API (`app/inventory/`, permission `inventory.manage`, documented in `openapi.json`):**
- `GET /api/inventory` returns:
  - one item per material, with `category`, `prepared`, `consumed`, `available` and `wasted`, from today's `inventory_view`;
  - the ORNAMENTAL counter, from `ornamental_count`;
  - the categories the form can choose from (the three `INVENTORY_CATEGORIES`);
  - the most recent blank preparations, newest first, with a small fixed limit. Each has its date, category, quantity, prepared by and created at.
- `POST /api/blank-preparations` takes `category` (required, one of the inventory categories), `quantity` (required, whole number of at least 1), `prep_date` (optional ISO date; empty stores NULL as today) and `prepared_by` (optional, trimmed, empty means NULL). It inserts the row and runs `recalc_inventory` in the same transaction, then answers `201` with the created preparation.
  - Invalid body: `400` with a Spanish field message (tú voice).
  - Missing token: `401`. Missing permission: `403`. Missing `X-Requested-With`: `403` from the shared check.
- API tests in `tests/api/` for both endpoints: success, each validation error, 401 and 403.

**Screen `/inventory` (Next):**
- One stock card per Lámina category: available as the large number, with negative values marked as a problem; Alistado, Consumido and Desperdicio (wasted, with today's hint that annulled plates are included in Consumido); the consumed percentage bar; and today's warning when available is negative. Copy follows the UX rules (no em dash).
- The ORNAMENTAL counter card ("placas hechas"), with a real singular and plural.
- A table of recent Alistamientos, with a one-line empty state.
- A panel (with its open state in the URL) with the registration form: Categoría, Cantidad, Fecha, Alistado por. Field errors appear under each field. Success shows a toast and refreshes the cards and the table without reloading the page. A 403 or an expired session is handled like on the customers screen.
- `loading.tsx` and `error.tsx`, Storybook stories for the components, light and dark mode.
- Playwright: registering an Alistamiento updates the stock shown without a reload, and axe reports no issues in light and dark mode.

**Switch:**
- Add `deploy/nginx/routes/inventory.conf` sending `/inventory` to `front`.
- Set `legacy: false` for the inventory entry in `nav.ts`, and update the Flask nav entry in `app/web/navigation.py` so it still links to `/inventory` once the endpoint is gone.
- Delete `inventory.html`, the Flask `/inventory` and `/inventory/alistado` routes and `tests/web/test_inventory.py`.
- No Spanish-URL redirect is needed: `/inventory` is already the path, and `/inventory/alistado` was only a form POST target, never a bookmarkable page.
- Update the docs that describe these routes, such as the `app/web/app.py` header and `docs/`.

**Left out:** low-stock alerts, any new inventory rule, and editing or deleting past Alistamientos. The ALISTAMIENTO rows that come in through /ingest are unchanged.

## Why
The current page is one small blueprint (`app/inventory/routes.py`, two routes) on top of repository functions that already do all the calculations. The API can reuse them unchanged, plus one new read for the recent list. `docs/MIGRATION_PLAN.md` lists inventory as the next domain in Phase 4, and the customers screen is a working template for every piece. Risk is medium rather than low: the change writes inventory data, adds a public API surface with permission checks, changes nginx routing and deletes the old page in the same PR.
