DECISION: ACCEPT
RISK: medium
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted as written: the pricing API (`GET/PUT /api/plate-type-prices`) plus a Next `/prices` screen with inline editing, replacing the Jinja `/precios` page.
- The dependency is met: the customers pilot (#130 API, #131 screen) is merged and `docs/MIGRATION_PLAN.md` lists pricing next.
- It is small: one table, two existing repository functions, one template, and the building blocks (`MoneyInput`, `Plate`, Playwright, the nginx route pattern) already exist.
- Two edge cases are settled below: a plate type that is "sin tarifa", and whole-peso prices.

## Scope
Build:
- **API** in `app/pricing/` (`APIBlueprint`, Pydantic schemas, a thin service over the existing `repository.price_list` / `repository.set_price`):
  - `GET /api/plate-type-prices` returns `{"items": [...]}` with one item for each plate type in `PLATE_TYPES` order: `plate_type`, `unit_price` (null when the type has no price yet, "sin tarifa", never 0), `updated_at` and `updated_by` (both null in that case). Allowed with `pricing.manage` or `orders.capture`. Any other user gets 403, and a request with no token gets 401.
  - `PUT /api/plate-type-prices/{plate_type}` with body `{"unit_price": <int>}`. It needs `pricing.manage` and `X-Requested-With`. The price must be a whole number greater than 0 (COP pesos, which is what `MoneyInput` produces). An empty, non-numeric or <= 0 value returns 400 with a Spanish field message, using the same wording as today's `_parse_unit_price`. An unknown `plate_type` returns 404. A successful update returns 200 with the updated item and records `updated_by` from the signed-in user, as the HTML route does today.
  - Regenerate `openapi.json` and the typed front-end client.
- **Screen `/prices`** (`frontend/src/features/pricing/`): a table with one row per plate type showing a `<Plate>`-styled type chip, the price (or "Sin tarifa"), when it last changed (Bogotá time) and who changed it. A `pricing.manage` user edits the price inline with `MoneyInput`: Enter saves, Esc cancels, and an invalid value shows its error under the field. A successful save shows a toast with Undo, which PUTs the previous price back. When the type had no price before, the toast has no Undo, because there is no endpoint to clear a price and this PR adds none. The screen also has `loading.tsx`, `error.tsx`, a no-permission state, light and dark mode, and Storybook states.
- **Switch-over**: `deploy/nginx/routes/prices.conf` sends `/prices` to Next and answers `/precios` with a permanent redirect to `/prices`. The `nav.ts` entry becomes a Next link to `/prices` with `legacy: false`. The Flask nav entry in `app/web/navigation.py`, which points at `pricing.precios`, must link to `/prices` or be removed so the remaining Jinja pages don't break. Delete `pricing.html`, the `/precios` routes and `tests/web/test_pricing.py`. Update `docs/` where it mentions `/precios`.
- **Tests**: API tests in `tests/api/` (list, PUT success, invalid price 400 with field message, 404 unknown type, 401, 403 for production on PUT and on GET, GET allowed for point of sale), component tests, and a Playwright spec in which an admin edits a price and Undo restores it.

Left out: price history screen; clearing a price back to "sin tarifa"; any change to how orders snapshot prices (`current_prices` callers are untouched).

## Why
The current editor is `app/pricing/routes.py`: two routes over `repository.price_list` and `repository.set_price` that already hold the rules (valid plate types, "sin tarifa" as no row, upsert). That makes the API thin, and the issue follows the pattern the customers pilot (#130, #131) already proved. The risk is medium rather than low because the change edits prices, which feed every new order, and it moves a permission-guarded write to a new endpoint and changes routing.
