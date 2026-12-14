# Move prices to the API and a Next screen

> Issue #132: Move prices to the API and a Next screen

## Summary
- Adds `GET /api/plate-type-prices` and `PUT /api/plate-type-prices/{plate_type}` in `app/pricing/`, following the customers API pattern (#130), over the existing `repository.price_list` / `repository.set_price`.
- Builds the Next `/prices` screen in `frontend/src/features/pricing/`: one row per plate type, a plate-coloured type chip, and inline price editing with `MoneyInput` (Enter saves, Esc cancels) plus a toast with Undo.
- Switches the route: `deploy/nginx/routes/prices.conf` sends `/prices` to Next and answers `/precios` with a 301. Both nav configs point at `/prices`, and `pricing.html`, `app/pricing/routes.py` and `tests/web/test_pricing.py` are deleted.
- Follows intake's settled edge cases: "sin tarifa" is `null` (never 0), prices are whole pesos > 0, Undo is offered only when a previous price existed, and clearing a price is out of scope.
- Page pattern: List / Index (Pattern 1), with no search or pagination because the list is the fixed 7 plate types.

## Context

**Today's Flask screen (parity source).**
- `app/pricing/routes.py`: `GET /precios` renders `app/web/templates/pricing.html` from `repository.price_list(conn)`. `POST /precios/<plate_type>` parses the price with `_parse_unit_price` and calls `repository.set_price(conn, plate_type, unit_price, updated_by=signed_in_user().username)`, then `conn.commit()`. Both routes are `@permission_required("pricing.manage")` (admin only). On a `ValueError` it re-renders the page with the message and status 400.
- `_parse_unit_price` messages (keep this wording): `"El precio no puede estar vacío."` (blank), `"'<raw>' no es un precio válido."` (non-numeric), `"El precio tiene que ser mayor que cero."` (<= 0). `repository.set_price` raises `"'<plate_type>' no es un tipo de placa válido."` for a type outside `normalize.PLATE_TYPES`.
- `pricing.html` has the heading "Tarifas por tipo de placa" and the help line "Precio sugerido por tipo de placa. Es un valor editable al cargar cada orden — no bloquea el precio real cobrado." Its columns are Tipo de placa, Precio (`$95.000`, or "sin tarifa" in muted italic), Actualizado (`bogota("%Y-%m-%d %H:%M")`), Actualizado por, and Acciones (a text input prefilled with the current price plus Guardar). Errors show as one red line above the table.
- `app/pricing/repository.py`: `PriceRow(plate_type, unit_price: Decimal | None, updated_at, updated_by)`. `price_list` returns one row per `PLATE_TYPES` entry in that order. `set_price` upserts and moves `updated_at` to `now()`. `current_prices` is used by orders and must not change. The column is `plate_type_prices.unit_price NUMERIC(12,2) NOT NULL` (`init.sql`), and the table starts empty.
- `app/pricing/__init__.py` holds the domain docstring and dependency rule.

**Pattern to copy (customers pilot).**
- API: `app/customers/api.py` (an `APIBlueprint` with `url_prefix`, `abp_tags`, an `after_request` `no-store`, a body declared for the contract only through `bp.components_schemas[...]` plus `openapi_extensions={"requestBody": ...}`, the body validated by hand, path models), `app/customers/schemas.py` and `app/customers/service.py` (domain exceptions such as `CustomerNotFoundError` and `CustomerValidationError(fields)`). Shared helpers are in `app/shared/api.py`: `error_response`, `field_error_response` (400 `invalid_fields` with `fields`), `http_error_response(404)`, `ErrorResponse` and `FieldErrorResponse`. The X-Requested-With check is already global for PUT under `/api`. Registration happens in `app/web/app.py` with `csrf.exempt(customers_api_bp)` and `app.register_api(customers_api_bp)`. Full rules are in `docs/WEB.md`, "Domain API pattern".
- API tests: `tests/api/test_customers_api.py` (the `admin` fixture through `api_login`, `_assert_error`, `XHR` from `tests/api/_helpers.py`, and the users from `tests/conftest.py`: `TEST_USERNAME` admin, `PRODUCCION_USERNAME` production, `PUNTO_VENTA_USERNAME` point of sale). `tests/api/test_openapi.py` has `EXPECTED_OPERATIONS` and `FIELD_ERROR_RESPONSES`.
- Front end: `frontend/src/features/customers/` (`api/customer-keys.ts` key factory, one hook per endpoint such as `use-customers.ts` and `use-update-customer.ts`, `components/customers-screen.tsx` with the `usePermission` gate and `StatusMessage` "Sin permiso para esta pantalla", `customers-table.tsx` on `DataTable`, `index.ts`). Route files are in `frontend/src/app/(app)/customers/` (`page.tsx`, `loading.tsx`, `error.tsx`). The e2e spec `frontend/e2e/customers.spec.ts` stubs the API with an in-memory store and runs axe. Pilot lessons are in `docs/FRONTEND.md`, "Customers (`/customers`)".
- `frontend/src/features/customers/api/retry.ts` (`retryUnlessClientError`) is feature-local. `eslint-plugin-boundaries` forbids one feature importing another.
- Shared pieces to reuse: `src/components/money-input.tsx` (whole pesos, `value: number | null`), `src/components/plate-style.ts` (`plateStyle(type)`, the colour classes behind `<Plate>`), `src/components/plate.tsx`, `src/components/toast.ts` (`toastSuccess(message, { undo: { onUndo } })`, `toastError`), `src/components/data-table`, `src/components/page-header.tsx`, `src/components/empty-state.tsx`, `src/components/skeleton-variants.tsx`, `src/lib/format.ts` (`formatCurrency`, `formatDateTime` in America/Bogota), `src/lib/api/client.ts` and `errors.ts` (`unwrap`, `ApiError` with `.fields`), and `src/lib/auth` (`usePermission`, `Can`).

**Routing and navigation.**
- `deploy/nginx/nginx.conf` includes `routes/*.conf` inside a server that listens on 8000 behind the informes nginx. Existing route files are `customers.conf`, `login.conf` and `shell.conf`; their rules are in `deploy/nginx/routes/README.md` (no `proxy_set_header` in a location).
- `frontend/src/features/shell/nav.ts`: entry `{ id: "precios", href: "/precios", permission: "pricing.manage", legacy: true }`, and `"precios"` in `LANDING_ORDER`. `frontend/test/shell-nav.test.ts` and `frontend/e2e/shell.spec.ts` assert on these.
- `app/web/navigation.py` `NAV_ITEMS` has `("pricing.precios", "Precios", "pricing.manage", ("pricing.precios",))`. Literal paths are supported, as `"/customers"` shows.

**Flask tests that use `/precios` as a sample page** (they break once the route is gone): `tests/web/test_csrf.py` (`TestPricing`), `tests/web/test_permissions.py` (lines ~88, 138, 155, 163-173, 197), `tests/web/test_login.py` (~131), `tests/web/test_roles.py` (~130, 164) and `tests/web/test_role_admin.py` (~98).

**Docs that describe `/precios`:** `docs/WEB.md` (route table rows at ~57-58, the `pricing.html` row at ~603, the intro at ~18), `docs/FRONTEND.md` ("Users, roles, prices, inventory, customers"), `docs/MIGRATION_PLAN.md` ("Phase 4", item 2), `docs/DATABASE.md` (~13, ~488), `docs/DOMAINS.md` (~706), `README.md` (~62), `deploy/nginx/routes/README.md`, the docstring in `app/web/app.py` (~29) and `app/pricing/__init__.py`.

**Design references (21st.dev, inspiration only; build with the project's tokens and components):**
1. Editable Data Table, https://21st.dev/@starc007/components/table-editable: a quiet bordered table with right-aligned money column; reference for the table frame and the numeric column alignment.
2. Table Edit, https://21st.dev/@ruixen.ui/components/table-edit: a row-level edit affordance at the row end; reference for where the per-row edit action sits.
3. Inline Edit Settings, https://21st.dev/@felipemenezes098/components/settings-3: the "Click, Enter or F2 to edit · Esc cancels" hint; reference for the keyboard model and a one-line shortcut hint.
4. Inline Edit, https://21st.dev/@ebnsina/components/inline-edit: a read value that turns into an input in place with no layout shift; reference for the view/edit swap inside a cell.
5. Inline Edit, https://21st.dev/@0xUrvish/components/inline-edit: a pencil icon button next to the value; reference for the edit trigger as an icon button with a tooltip.

## Requirements

### API (`app/pricing/`)
1. New `app/pricing/schemas.py` with these Pydantic models: `PlateTypePriceOut` (`plate_type: str`, `unit_price: int | None`, `updated_at: datetime | None`, `updated_by: str | None`), `PlateTypePriceList` (`items: list[PlateTypePriceOut]`), `PlateTypePricePath` (`plate_type: str`) and `PlateTypePriceUpdate` (`unit_price`, declared for the contract as an integer).
2. New `app/pricing/service.py` with the rules, and no commits: `list_prices(conn)` over `repository.price_list`, and `update_price(conn, plate_type, raw_unit_price, updated_by)`. `update_price` raises `PlateTypeNotFoundError` when `plate_type` is not in `PLATE_TYPES`, and `PriceValidationError(fields)` with a `{"unit_price": <message>}` map. It then calls `repository.set_price` and returns the updated row. Validation of the raw JSON value:
   - missing, `null` or a blank string: `"El precio no puede estar vacío."`;
   - anything that is not a JSON integer (a non-blank string, a float, a boolean, a list or an object): `"'<value>' no es un precio válido."`, where `<value>` is the value as sent;
   - an integer <= 0: `"El precio tiene que ser mayor que cero."`;
   - an integer above 9 999 999 999 (larger than `NUMERIC(12,2)` holds): `"El precio es demasiado alto."`, so this case never becomes a 500.
3. New `app/pricing/api.py`: `APIBlueprint("pricing_api", __name__, url_prefix="/api/plate-type-prices", abp_tags=[Tag(name="pricing")])` with an `after_request` that sets `Cache-Control: no-store`.
   - `GET ""` takes `@permission_required("pricing.manage", "orders.capture")` and answers 200 `{"items": [...]}` with one item per `PLATE_TYPES` entry in that order. A type with no row has `unit_price`, `updated_at` and `updated_by` all `null`. `unit_price` is whole pesos, with a stored Decimal rounded half up.
   - `PUT "/<plate_type>"` takes `@permission_required("pricing.manage")`. Its body is validated by hand: a body that is not a JSON object, or that has any key other than `unit_price`, answers 400 `invalid_body` with a Spanish message in the style of the customers API. A `PriceValidationError` answers `field_error_response(fields)` (400 `invalid_fields`, `fields.unit_price`). An unknown type answers `http_error_response(404)`. Success commits and answers 200 with the updated `PlateTypePriceOut`, with `updated_by` set to `signed_in_user().username`.
   - Every route lists its success model and each error status (400/401/403/404) in `responses`. The PUT 400 is `FieldErrorResponse`.
4. Register the API in `app/web/app.py` next to `customers_api_bp` (`csrf.exempt` and `app.register_api`).
5. Delete `app/pricing/routes.py` and `app/web/templates/pricing.html`, and remove the `pricing_bp` import and registration from `app/web/app.py`. Update the docstrings in `app/web/app.py` and `app/pricing/__init__.py`.
6. `app/web/navigation.py`: the pricing entry becomes `("/prices", "Precios", "pricing.manage", ())`, in the same position.
7. Regenerate `openapi.json` (`python -m app.openapi_export`). Add both operations to `EXPECTED_OPERATIONS`, and the PUT 400 to `FIELD_ERROR_RESPONSES`, in `tests/api/test_openapi.py`.

### Screen (`/prices`)
8. Page pattern: **List / Index (Pattern 1)** inside the app shell: a `PageHeader` "Precios" with one line of help, then the table in a visible bordered frame. There is no search, no filters and no pagination: the list is always the 7 plate types.
9. Feature folder `frontend/src/features/pricing/`:
   - `api/price-keys.ts` (the key factory), `api/use-prices.ts` (GET) and `api/use-update-price.ts` (PUT). On success the mutation writes the returned item into the list cache, and it does not refetch the whole list.
   - `components/`: a connected `prices-screen.tsx` that gates on `usePermission("pricing.manage")` and otherwise shows `StatusMessage` "Sin permiso para esta pantalla" with a "tú" message, as the customers screen does. The rest are presentational components with stories, one component per file and under about 150 lines.
   - `schemas.ts` and `index.ts`.
   - Move `retryUnlessClientError` to `src/lib/api/retry.ts` and import it from both the customers and pricing hooks (no copy).
10. Route files are `frontend/src/app/(app)/prices/page.tsx` (thin), `loading.tsx` (header plus a 7-row skeleton table) and `error.tsx`, with metadata title "Precios".
11. Table columns:
    - **Tipo de placa:** a chip coloured with `plateStyle(type)` from `src/components/plate-style.ts` (the same classes as `<Plate>`), showing the stored type text (`CARRO PARTICULAR`) with the type as its tooltip and accessible name.
    - **Precio:** `formatCurrency`, right-aligned with tabular numbers, or "Sin tarifa" in muted text when `null`.
    - **Actualizado:** `formatDateTime`, empty when `null`.
    - **Actualizado por:** the user, empty when `null`.
12. Inline editing, only for `pricing.manage`:
    - Each row has an edit trigger: an icon button with a tooltip and an accessible name such as "Editar precio de CARRO PARTICULAR". Clicking the price cell does the same.
    - Editing swaps the price cell for a labelled `MoneyInput`, prefilled with the current price (empty for "Sin tarifa") and focused, plus Guardar and Cancelar controls. The swap causes no layout shift beyond the cell.
    - **Enter** saves and **Esc** cancels, restoring the value and returning focus to the trigger. Only one row is in edit mode at a time.
    - While saving, the controls are disabled.
    - Saving an unchanged value just closes the editor and sends no request.
    - Empty or 0 is checked on the client with the same Spanish messages as the API. Any `400 invalid_fields` message from `ApiError.fields.unit_price` is shown under the field, the editor stays open and the typed value is kept. Any other error (403, 404, network) shows `toastError` with the `ApiError` message and keeps the editor open.
13. After a successful save, `toastSuccess("Precio de <TIPO> guardado")` (or similar copy that follows the UX rules). When the row had a previous price, the toast has Undo, which PUTs that previous price back and, on success, shows a confirmation toast. When the row was "Sin tarifa", there is no Undo.
14. A load error shows the `ApiError` message with "Reintentar" inside the table frame. Loading uses skeleton rows inside the frame.
15. Light and dark mode use only design tokens. The screen is usable from 375 px to 1280 px (the table scrolls inside its frame). UX copy follows `docs/FRONTEND.md`, "Writing the interface": tú, no em dashes, no exclamation marks. The old help line's em dash must not be carried over.

### Switch-over
16. New `deploy/nginx/routes/prices.conf`:
    - `location = /prices { proxy_pass $front; }`;
    - `location = /precios { absolute_redirect off; return 301 /prices; }`. `absolute_redirect off` keeps nginx from building `http://<host>:8000/prices` behind the edge proxy.
    - No `proxy_set_header`.
17. `frontend/src/features/shell/nav.ts`: the entry becomes `{ id: "prices", label: "Precios", href: "/prices", permission: "pricing.manage", icon: TagsIcon, legacy: false }`, and `LANDING_ORDER` uses `"prices"` in the same position. Update `frontend/test/shell-nav.test.ts` and `frontend/e2e/shell.spec.ts` to match.
18. Delete `tests/web/test_pricing.py` and `TestPricing` in `tests/web/test_csrf.py`. Update the other `tests/web/` tests listed in Context so they no longer request `/precios`. A permission check moves to `GET /api/plate-type-prices` or to another Flask page with the same intent. A nav-link check asserts `href="/prices"` instead. Keep each test's intent.

### Tests
19. `tests/api/test_pricing_api.py` (database tests) covers:
    - GET as admin: 7 items in `PLATE_TYPES` order, all `null` on an empty table, a set price as an int with `updated_by`;
    - GET as point of sale: 200;
    - GET as production: 403;
    - GET with no token: 401;
    - PUT as admin: 200 with the item, and the price stored;
    - PUT a second time: `updated_at` moves forward;
    - PUT with blank, `null`, `"abc"`, `1.5`, `true`, 0, a negative value and too large a value: 400 `invalid_fields` with the exact `fields.unit_price` message;
    - PUT with a non-object body or an extra key: 400 `invalid_body`;
    - PUT to an unknown type: 404;
    - PUT as production and as point of sale: 403;
    - PUT without `X-Requested-With`: 403 `missing_requested_with`;
    - PUT with no token: 401;
    - `Cache-Control: no-store` on the answers.
    The validation rules get unit tests in `tests/core/test_pricing_service.py` where they need no database.
20. Vitest component tests in `frontend/test/pricing.test.tsx` cover:
    - the rows render, with "Sin tarifa";
    - Enter saves and Esc cancels;
    - a field error appears under the input;
    - Undo is present only when there was a previous price, and it calls the PUT with that price;
    - the no-permission state.
21. Storybook stories for each presentational component, covering: loaded, "Sin tarifa" rows, editing, saving, field error, load error, loading, and no permission.
22. Playwright `frontend/e2e/prices.spec.ts` stubs the session and `/api/plate-type-prices` with an in-memory store, as `customers.spec.ts` does, and is skipped under `E2E_BASE_URL`. In it, an admin opens `/prices`, edits a price inline, saves with Enter, sees the new price and the toast, clicks Undo, and sees the old price again. It also runs axe on the screen in light and dark mode with no violations.

### Docs
23. Update the docs:
    - `docs/WEB.md`: remove the `/precios` route rows, the `pricing.html` template row and the intro mention. Add a "Pricing endpoints" table under "API" in the same shape as "Customers endpoints".
    - `docs/FRONTEND.md`: add a "Prices (`/prices`)" section in the same shape as Customers (URL, columns, inline edit keys, Undo rule, error placement), and any new lessons.
    - `docs/MIGRATION_PLAN.md`: Phase 4 item 2 is marked done with the issue number.
    - `deploy/nginx/routes/README.md`: describe `prices.conf` and the `absolute_redirect off` redirect pattern for old Spanish URLs.
    - `README.md`, `docs/DATABASE.md` and `docs/DOMAINS.md`: `/precios` becomes `/prices`.
    - `CLAUDE.md` needs no change unless a path it lists changes.

## Acceptance criteria
1. `GET /api/plate-type-prices` as admin returns 200 with 7 items in `PLATE_TYPES` order, and `unit_price: null` for types with no price. Verify with `.venv/Scripts/python -m pytest tests/api/test_pricing_api.py` (with the job's `TEST_POSTGRES_DB`).
2. The same GET as the point-of-sale user returns 200, as the production user returns 403, and with no token returns 401. These are covered in `tests/api/test_pricing_api.py`.
3. `PUT /api/plate-type-prices/CARRO%20PARTICULAR` with `{"unit_price": 95000}` as admin returns 200 with `unit_price: 95000` and `updated_by` set to the admin's username, and a later GET shows it. Covered in the same test file.
4. A PUT with `{"unit_price": 0}` returns 400 with `error.code == "invalid_fields"` and `error.fields.unit_price == "El precio tiene que ser mayor que cero."`. A blank or `null` value returns `"El precio no puede estar vacío."`, and `"abc"` returns `"'abc' no es un precio válido."`. Covered in the test file.
5. A PUT as the production user returns 403, a PUT without `X-Requested-With` returns 403 `missing_requested_with`, and a PUT to an unknown plate type returns 404. Covered in the test file.
6. `openapi.json` contains `/api/plate-type-prices` (get) and `/api/plate-type-prices/{plate_type}` (put). `tests/api/test_openapi.py` passes, and `cd frontend && npm run gen:api:check` passes.
7. `app/web/templates/pricing.html`, `app/pricing/routes.py` and `tests/web/test_pricing.py` no longer exist. `rg -n "/precios" app tests frontend/src` finds nothing.
8. `deploy/nginx/routes/prices.conf` exists, sends `location = /prices` to `$front`, and answers `location = /precios` with `absolute_redirect off;` and `return 301 /prices;`. It sets no `proxy_set_header`.
9. `frontend/src/features/shell/nav.ts` has the pricing entry with `href: "/prices"` and `legacy: false`. `app/web/navigation.py` has `"/prices"` for "Precios". The front-end tests pass (`cd frontend && npm run test -- --run`).
10. `cd frontend && npx playwright test e2e/prices.spec.ts` passes. In it, an admin edits a price inline, saves with Enter, clicks Undo in the toast, and the old price is shown again. Axe reports no violations in light and dark mode.
11. On `/prices` (`npm run dev` with the API stubbed or a local backend), the table shows the 7 plate types with coloured type chips and "Sin tarifa" for unpriced types. Esc while editing restores the previous value without a request. Saving a 0 shows "El precio tiene que ser mayor que cero." under the field. Saving a type that had no price shows a toast with no Undo.
12. A user without `pricing.manage` who opens `/prices` sees "Sin permiso para esta pantalla", and the sidebar shows no Precios entry. Covered by a Vitest test.
13. `cd frontend && npm run lint && npm run typecheck && npm run build` pass, including the boundaries rule: pricing does not import customers, and `retryUnlessClientError` lives in `src/lib/api/`.
14. `docs/WEB.md` has a "Pricing endpoints" table and no `/precios` route row. `docs/FRONTEND.md` has a "Prices (`/prices`)" section. `docs/MIGRATION_PLAN.md` marks pricing done. `deploy/nginx/routes/README.md` mentions `prices.conf`.
15. The PR description has the "Review checklist" section (the 6 points of `docs/FRONTEND.md`, "Mandatory review", each with how it was verified) and lists the improvements made over the issue and docs with their reasons, or says there were none.

## Out of scope
- A price history screen.
- Clearing a price back to "sin tarifa" (no DELETE endpoint, no null PUT).
- Any change to how orders snapshot prices: `current_prices` and its callers in `app/orders/` stay untouched, and so does the point-of-sale screen.
- Changing `app/pricing/repository.py` signatures or the `plate_type_prices` schema. No migration.
- Search, filters, sorting, pagination, bulk editing or a side panel on `/prices`.
- Migrating any other screen, or touching other nav entries.
- A Next redirect for `/precios` in `next.config.ts` (the redirect lives in the nginx route file, as the issue asks), and Flask-side redirects.
- Editing `factory/checks.sh` or `factory/config.json`.

## Assumptions
- **API file name `app/pricing/api.py`** (not `routes.py`). This follows `docs/WEB.md`, "Domain API pattern", and the customers API, and `routes.py` is deleted anyway.
- **The PUT only accepts a JSON integer.** A numeric string such as `"95000"` gets "no es un precio válido". The front end always sends a number from `MoneyInput`, and integer-only matches intake's "whole pesos".
- **The response's `unit_price` is an int** (half-up rounding of the stored `NUMERIC(12,2)`). Prices are whole COP pesos and `formatCurrency` drops decimals anyway. Stored data is not rewritten.
- **An upper bound of 9 999 999 999 with "El precio es demasiado alto."** Without it, an overflow of `NUMERIC(12,2)` would be a 500, and the bound adds no product behaviour.
- **Page pattern List / Index with no search or pagination.** The list is a fixed set of 7 plate types, so a search box would be noise. The table frame, header and states still follow the pattern.
- **The screen is gated on `pricing.manage` only.** `orders.capture` users can read the API for the point of sale, but the screen is an admin editor, as `/precios` was.
- **The nav id is renamed `precios` → `prices`.** Ids are code and the repo names code in English. Only `nav.ts` and its tests read the id.
- **The `/precios` redirect lives in nginx only**, with `absolute_redirect off`, as the issue and intake specify. The e2e cannot exercise it, so it is checked through the file and CI's `nginx -t`.
- **The old help line is replaced** with one line of help that follows the copy rules. The old text carries an em dash and explains internals.
