# Move inventory and blank preparation to the API and a Next screen

> Issue #133: Move inventory and blank preparation to the API and a Next screen

## Summary
- Spec for intake's scope: two JSON endpoints (`GET /api/inventory`, `POST /api/blank-preparations`) in `app/inventory/`, a Next `/inventory` screen, the nginx switch, and deleting the Jinja page.
- The stock numbers come unchanged from `app/inventory/repository.py` (`inventory_view`, `ornamental_count`, `recalc_inventory`). The only new SQL is a read of recent Alistamientos.
- It copies the patterns of the merged pricing work (#132: `app/pricing/api.py`, `features/pricing`, `prices.conf`, `e2e/prices.spec.ts`) and the customers pilot.
- Page pattern: **Dashboard / Overview** (the stock cards and the recent list). "Registrar alistamiento" opens the shared `SidePanel`, with its open state in the URL.
- Intake said #132 was not merged, but it is (`app/pricing/api.py`, `deploy/nginx/routes/prices.conf`, `docs/MIGRATION_PLAN.md` says "Done in #132"), so nothing blocks this job.

## Context

**Today (Jinja, to be deleted).**
- `app/inventory/routes.py` (blueprint `inventory`, registered in `app/web/app.py` line ~172):
  - `GET /inventory` renders `app/web/templates/inventory.html` from `repository.inventory_view(conn)`, `repository.ornamental_count(conn)` and `categories = sorted({*INVENTORY_CATS, *row categories})`.
  - `POST /inventory/alistado` reads `prep_date` (empty means NULL), `category` (stripped), `quantity` (`int()`, so bad input answers 500) and `prepared_by` (stripped, empty means NULL). It calls `insert_blank_preparation` and `recalc_inventory`, commits, and redirects to the page.
  - Both routes need `@permission_required("inventory.manage")`.
- `inventory.html` is what parity is checked against:
  - Heading "Inventario por categoría" and the help line "Disponible = Alistado − Consumido. La barra muestra cuánto del alistado ya se consumió."
  - One card per material row: the category, the `available` number (red when < 0, green otherwise) with "disponible" under it, then Alistado, Consumido and Desperdicio. Desperdicio has the tooltip "Placas anuladas (incluidas en el consumido)".
  - A bar of `consumed/prepared`, capped at 100% and turning red when over 100%, with "N% consumido" (0% when prepared is 0). When available < 0 the card warns "Negativo — probablemente faltan alistamientos por cargar."
  - A dashed ORNAMENTAL counter card with "placas hechas".
  - The form "Registrar alistamiento (entrada de blancos / material)": Categoría (select, required), Cantidad (number, min 1, required), Fecha (date, optional), Alistado por (text, placeholder "opcional") and the button "Agregar alistamiento".
  - There is no list of past Alistamientos today.
- `app/inventory/repository.py`:
  - `insert_blank_preparation(conn, *, prep_date, category, quantity, prepared_by) -> None` is also used by the /ingest pipeline (`app/orders/service.py`, `process_rows`).
  - `recalc_inventory`, `inventory_view` (rows ordered by category, with `category, prepared, consumed, available, wasted`) and `ornamental_count`.
- `blank_preparations` (`init.sql` line 70, `docs/DATABASE.md`) has the columns `id, prep_date DATE NULL, category TEXT NOT NULL FK, quantity INTEGER NOT NULL, prepared_by TEXT NULL, created_at TIMESTAMP DEFAULT now()`.
- `app/shared/normalize.py`: `INVENTORY_CATEGORIES` holds the three materials `CARRO PARTICULAR`, `MOTO PARTICULAR` and `PÚBLICO`. `app/web/helpers.py` line 30 has `INVENTORY_CATS = list(INVENTORY_CATEGORIES)`, and only `app/inventory/routes.py` uses it.
- Navigation:
  - `app/web/navigation.py` `NAV_ITEMS` has `("inventory.inventory", "Inventario", "inventory.manage", ("inventory.inventory",))`. `landing_url` and the Jinja `_nav.html` read it.
  - `frontend/src/features/shell/nav.ts` has the inventory entry with `legacy: true`.

**Patterns to copy (merged).**
- Back end:
  - The pricing API: `app/pricing/api.py` (`APIBlueprint`, `after_request` no-store, a body declared for the contract only and validated by hand, `field_error_response`), `app/pricing/schemas.py`, `app/pricing/service.py` (a `...ValidationError` carrying `fields`) and `tests/api/test_pricing_api.py`.
  - Shared plumbing: `app/shared/api.py` (`ErrorResponse`, `FieldErrorResponse`, `error_response`, `field_error_response`, the X-Requested-With check) and `tests/api/_helpers.py` (`XHR`, `api_post`, `api_login`).
  - Registration in `app/web/app.py` (`csrf.exempt(...)`, `app.register_api(...)`) and the docstring at its top.
  - `tests/api/test_openapi.py`: `EXPECTED_OPERATIONS` and `FIELD_ERROR_RESPONSES`.
  - The conventions in `docs/WEB.md`, "API" and "Domain API pattern".
- Front end:
  - `frontend/src/features/pricing/`: `api/price-keys.ts`, `use-prices.ts`, `use-update-price.ts`, `components/prices-screen.tsx` (`usePermission` and `PricesNoPermission`), `schemas.ts` with the API's messages as constants, `index.ts`.
  - `frontend/src/features/customers/components/customer-panel.tsx`: a `SidePanel` with a form, an error banner and a footer.
  - Route files in `frontend/src/app/(app)/prices/{page,loading,error}.tsx`.
  - Shared components in `frontend/src/components/`: `PageHeader`, `DataTable`, `SidePanel`, `EmptyState`, `StatusBadge`, `skeleton-variants`, `toast.ts` (`toastSuccess`/`toastError`), `date-range-picker` and `ui/select`, `ui/input`, `ui/label`.
  - `src/lib/format.ts` (`formatDate` handles date-only strings, `formatDateTime`), `src/lib/dates.ts` (`todayInBogota()`), `src/lib/api/errors.ts` (`ApiError`, `unwrap`, `ApiError.fields`) and `src/lib/api/retry.ts`.
  - `frontend/e2e/prices.spec.ts`: the API stubbed with an in-memory store, plus axe in light and dark.
- Routing:
  - `deploy/nginx/routes/prices.conf` and `customers.conf`, the README in `deploy/nginx/routes/`, and `tests/test_nginx_conf.py` (`test_prices_is_routed_to_next_...`).
- Docs that describe these routes:
  - `docs/WEB.md`: the routes table rows for `/inventory` and `/inventory/alistado` (lines ~54-55), the templates table row for `inventory.html` (~614), and the paragraph near line 18.
  - `docs/FRONTEND.md`: "Customers" and "Prices" sections (add an "Inventory" one).
  - `docs/MIGRATION_PLAN.md`: "Suggested order", item 3.
  - `docs/DOMAINS.md`: the inventory repository table (~349, ~401) and the mention of `/inventory/alistado` (~255).
  - Also `docs/ARCHITECTURE.md`, `docs/LOCAL_DEVELOPMENT.md` (~125), `README.md` (~64), `deploy/nginx/routes/README.md` and `CLAUDE.md` ("app/pricing/, app/inventory/..." bullet).
- Tests that hit the old pages and must change:
  - `tests/web/test_inventory.py`, to delete.
  - `tests/web/test_csrf.py` (~198-201, the `/inventory/alistado` CSRF case).
  - `tests/web/test_roles.py` (105-110, 140, 202-206).
  - `tests/web/test_permissions.py` (`TestCustomRole` 76-93, `TestAdminAlwaysHasEveryPermission` 138, `TestSeveralRoles` 146-157).
  - `tests/web/test_role_admin.py` (~96).
  - `tests/web/test_login.py` (131) only asserts `href` absence and can stay.
  - `frontend/e2e/shell.spec.ts` (~84-87) navigates to `/inventory` through the palette.

**Design references (21st.dev, inspiration only, no code taken).**
1. Stocks Dashboard, https://21st.dev/@moumensoliman/components/stocks-dashboard-shadcnui: the page layout, a row of compact metric cards above one bordered table.
2. Progress Card, https://21st.dev/@lavikatiyar/components/progress-card: one thin consumption bar under a label, with the value pair ("152 / 160") right-aligned. A reference for the card's consumed bar and its "Consumido / Alistado" numbers.
3. Card (card-10), https://21st.dev/@ravikatiyar162/components/card-10: a large, plain number as the card's hero, with a short label under it. A reference for "disponible".
4. Inventory Table, https://21st.dev/@arihantcodes_1f7b8c4d/components/inventory-table: a stock state shown as text plus a status colour (never colour alone), and a muted, restrained table frame. A reference for the negative-stock state and the Alistamientos table.

## Requirements

**API (`app/inventory/`)**

1. Add `app/inventory/api.py`:
   - Declare `bp = APIBlueprint("inventory_api", __name__, url_prefix="/api", abp_tags=[Tag(name="inventory")])` (or two prefixes, as long as the paths below are exact).
   - Add an `after_request` that sets `Cache-Control: no-store`.
   - Register it in `app/web/app.py` with `csrf.exempt(inventory_api_bp)` and `app.register_api(inventory_api_bp)` next to `pricing_api`.
   - Keep the routes thin: read the input, call `app/inventory/service.py`, return a schema.
   - Both endpoints use `@permission_required("inventory.manage")`.
2. Add `app/inventory/schemas.py` (Pydantic): `InventoryMaterialOut {category, prepared, consumed, available, wasted}` (ints), `BlankPreparationOut {id, prep_date: date | None, category, quantity, prepared_by: str | None, created_at: datetime}`, `InventoryOut` and `BlankPreparationCreate` (contract only, `extra="forbid"`). Serialize with `model_dump(mode="json")` as pricing does.
3. `GET /api/inventory` answers 200 with:
   - `items`: `inventory_view` as is, in its order. Values may be negative.
   - `ornamental_count`: from `ornamental_count`.
   - `categories`: `list(INVENTORY_CATEGORIES)`, the options the form offers.
   - `recent_blank_preparations`: at most 20 rows, ordered `created_at DESC, id DESC`. This includes rows created by /ingest's ALISTAMIENTO lines.
   - It also answers 401 without a token and 403 without `inventory.manage`.
4. Add `app/inventory/repository.py::recent_blank_preparations(conn, limit)` for that read. Make `insert_blank_preparation` end with `RETURNING id, prep_date, category, quantity, prepared_by, created_at` and return that row. The /ingest caller ignores the return value and keeps working unchanged. Do not change `recalc_inventory`, `inventory_view` or `ornamental_count`.
5. Add `app/inventory/service.py` with:
   - `BlankPreparationValidationError(fields)` (like `PriceValidationError`).
   - `create_blank_preparation(conn, body: dict)`: validates, inserts and runs `recalc_inventory` in the same transaction (the route commits), then returns the row.
   - `inventory_overview(conn)` for the GET.
   - The message constants, so the front end can mirror them.
6. `POST /api/blank-preparations` takes a JSON object with only the keys `category`, `quantity`, `prep_date` and `prepared_by`:
   - A non-object body or an unknown key answers **400** `invalid_body`.
   - Each bad field answers **400** `invalid_fields` with `fields`, every bad field at once:
     - `category`: required, a string exactly equal to one of `INVENTORY_CATEGORIES`. Missing or blank: "Elige la categoría." Any other value: "Elige una categoría de la lista."
     - `quantity`: required, a JSON integer (not a bool or a string), from 1 to 100000. Missing or null: "Escribe la cantidad." Not an integer: "La cantidad tiene que ser un número entero." Below 1: "La cantidad tiene que ser mayor que cero." Above 100000: "La cantidad es demasiado alta."
     - `prep_date`: optional. `null`, missing or blank stores NULL. Otherwise it must be a `YYYY-MM-DD` string of a real date, or the API answers "Escribe una fecha válida."
     - `prepared_by`: optional, a string or null. It is stripped, and blank stores NULL. More than 100 characters: "El nombre es demasiado largo."
   - Success answers **201** with `BlankPreparationOut`.
   - Missing `X-Requested-With` answers **403** `missing_requested_with` (the shared check). It also answers 401 without a token and 403 without the permission.
7. Document every response (success and each error status, `FieldErrorResponse` for the POST's 400) in `responses={...}`.
   - Regenerate `openapi.json` (`python -m app.openapi_export`) and `frontend/src/lib/api/schema.d.ts` (`cd frontend && npm run gen:api`), and commit both.
   - Add both operations to `EXPECTED_OPERATIONS`, and the POST's 400 to `FIELD_ERROR_RESPONSES`, in `tests/api/test_openapi.py`.
8. Add `tests/api/test_inventory_api.py` (database tests, pricing's style):
   - GET: the shape and values (a preparation plus plates give the expected prepared, consumed, available and wasted, a negative available, the ornamental count, the three categories), the recent list order and its 20-row limit, 401, 403 for a user without `inventory.manage` (e.g. the production user), and no-store.
   - POST: 201 with the row, and the stored row plus the recalculated `inventory_categories.prepared`. Also cover blank `prep_date` and `prepared_by` stored as NULL, every validation message above, `invalid_body` (a non-object and an unknown key), `missing_requested_with`, 401 and 403.
   - Unit tests in `tests/core/` for the service's validation where they need no database.

**Delete the Jinja page**

9. Delete `app/inventory/routes.py`, `app/web/templates/inventory.html` and `tests/web/test_inventory.py`, and the blueprint's import and registration in `app/web/app.py`. Remove `INVENTORY_CATS` from `app/web/helpers.py` once nothing uses it.
10. Change the `app/web/navigation.py` entry to the literal path `("/inventory", "Inventario", "inventory.manage", ())`, with a comment like the prices and customers entries, so the Jinja nav and `landing_url` still point to `/inventory`.
11. Update the `tests/web/` tests that requested `GET /inventory` or `POST /inventory/alistado`:
    - Use `/api/inventory` (with `XHR` for POSTs to `/api/blank-preparations`) for permission checks.
    - Keep the nav and landing assertions (`href="/inventory"`, landing `/inventory`) on a page Flask still serves, or through `landing_url`, as `TestCustomersScreenIsNext` does.
    - Add a test that Flask answers 404 to `GET /inventory` and `POST /inventory/alistado`.
    - Move the CSRF case in `test_csrf.py` to another Jinja form, or drop it if an equivalent case already exists there.

**Routing**

12. Add `deploy/nginx/routes/inventory.conf` with `location = /inventory { proxy_pass $front; }` only. It has no `proxy_set_header` and no Spanish redirect (see Assumptions).
13. Add a `tests/test_nginx_conf.py` test like the prices one, asserting that `/inventory` goes to `$front`.
14. In `frontend/src/features/shell/nav.ts`, set the inventory entry to `legacy: false`. Keep `frontend/e2e/shell.spec.ts` passing.

**Screen `/inventory` (Next)**

15. Page pattern: **Dashboard / Overview** (`.claude/skills/page-patterns`, pattern 4).
    - Layout: `PageHeader` "Inventario" with the primary button "Registrar alistamiento", then the stock cards (at most 4: three Láminas plus ORNAMENTAL), then the supporting table "Alistamientos recientes".
    - The only write is the slide-over form (requirement 19).
16. Routes and feature folder:
    - Route files: `frontend/src/app/(app)/inventory/page.tsx` (thin, `metadata.title = "Inventario"`, rendering inside `Suspense` since it reads the URL), `loading.tsx` (skeleton of the cards and table rows, announced once) and `error.tsx` (`StatusMessage` "No pudimos cargar el inventario" with "Reintentar", like `prices/error.tsx`).
    - Feature folder `frontend/src/features/inventory/`: `api/inventory-keys.ts`, `use-inventory.ts` and `use-create-blank-preparation.ts`; `components/`; `schemas.ts` (Zod plus the API's message constants, types from `schema.d.ts`); `index.ts`.
    - Respect the boundaries rules, one component per file under ~150 lines, connected vs. presentational components, and no inline styles or one-off colours.
17. Permission: a user without `inventory.manage` sees "Sin permiso para esta pantalla" (a component like `PricesNoPermission`, with tú copy).
18. Stock card per material (presentational, with stories):
    - The category as stored, with `available` as the large number and "disponible" under it.
    - Negative available uses the danger token, plus a text cue (never colour alone): "Faltan alistamientos por registrar" or similar copy without an em dash or "Ojo".
    - Alistado, Consumido and Desperdicio. Desperdicio has a tooltip or description equivalent to "Placas anuladas, incluidas en el consumido".
    - A consumed bar from 0 to 100% with an over-100% state, and "N % consumido" (0 when prepared is 0), as an accessible progressbar or with a text equivalent.
    - The ORNAMENTAL card shows the count with a real plural ("1 placa hecha", "N placas hechas").
    - Numbers use tabular figures. The help line, if kept, is one line at most and has no "=" formula paragraph.
19. "Registrar alistamiento" opens a `SidePanel`. Its open state is a `nuqs` URL parameter (e.g. `?registrar=1`), so a reload restores it.
    - The form (React Hook Form plus Zod, validated on blur and on submit, mirroring the API's rules and messages) has:
      - Categoría (`ui/select` from `categories`, required, no preselected value).
      - Cantidad (a numeric input, whole number, min 1).
      - Fecha (date, prefilled with `todayInBogota()`, clearable).
      - Alistado por (text, optional).
      - The footer "Cancelar" / "Registrar alistamiento".
    - A `400 invalid_fields` puts each `fields` message under its field. Any other error (403, network) is one banner at the top of the panel. The typed values are kept either way.
    - An expired session follows the shared API client's refresh and login redirect, as on `/prices`.
    - While saving, the submit is disabled and shows that it is pending.
20. On 201:
    - Toast "Alistamiento registrado" (no Undo: the API has no delete).
    - Close the panel and reset the form.
    - Invalidate `inventoryKeys`, so the cards and the table refresh without a reload.
21. The "Alistamientos recientes" table uses `DataTable`:
    - Columns: Fecha (`formatDate`, or "Sin fecha" muted when null), Categoría, Cantidad (right-aligned, tabular), Alistado por (muted "Sin nombre" when null) and Registrado (`formatDateTime` of `created_at`).
    - Empty state: one line, "Sin alistamientos todavía", with the "Registrar alistamiento" action.
    - Load error: the `ApiError` message with "Reintentar".
    - Narrow screens scroll the table inside its frame.
22. The screen meets the shared rules:
    - Works and passes contrast checks in light and dark mode, at 375 px and 1280 px.
    - 44 px controls, visible focus, and focus returns to "Registrar alistamiento" when the panel closes.
    - UX copy rules: tú, no em dashes or exclamation marks, real plurals, sentence case, glossary words "Lámina" and "Alistamiento".
23. Add Storybook stories for each presentational component: the stock card (positive, zero prepared, negative, over 100%), the ornamental card (0, 1, many), the table (empty, one, many, long name, loading, error), the form (empty, field errors, banner, pending) and the no-permission state.
24. Add Vitest tests for the Zod schema and validation messages and for the plural helper, if one is added.
25. Add `frontend/e2e/inventory.spec.ts` (next dev, with the API stubbed in memory as in `prices.spec.ts`):
    - Registering an Alistamiento through the panel updates the card's numbers and adds the table row without a page reload.
    - A 400 `invalid_fields` shows the message under its field.
    - axe reports no violations in light and dark mode.

**Docs**

26. Update the docs:
    - `docs/WEB.md`: remove the two Flask route rows and the `inventory.html` template row, and add an "Inventory endpoints" table under "API" like "Pricing endpoints", with every status and message.
    - `docs/FRONTEND.md`: add an "Inventory (`/inventory`)" section like "Prices", with any lessons.
    - `docs/MIGRATION_PLAN.md`: mark inventory done in "Suggested order".
    - `deploy/nginx/routes/README.md`: list `inventory.conf`.
    - `docs/DOMAINS.md`: the repository table (new function and `RETURNING`), the new `service.py`, and the `/inventory/alistado` mention.
    - The `app/web/app.py` docstring, `docs/ARCHITECTURE.md`, `docs/LOCAL_DEVELOPMENT.md`, `README.md` and the `CLAUDE.md` bullet for `app/inventory/` (now `api.py`, `schemas.py`, `service.py`, `repository.py`, no HTML routes).
27. The PR description has the "Review checklist" (the 6 points of `docs/FRONTEND.md`, "Mandatory review", each with how it was verified). It also lists each improvement over the issue, docs or prototype with its reason, or says there were none.

## Acceptance criteria
1. `GET /api/inventory` as admin returns 200 with `items` (3 materials), `ornamental_count`, `categories` and `recent_blank_preparations`, and `Cache-Control: no-store`. Without a token it returns 401 and without `inventory.manage` 403. Verify with `pytest tests/api/test_inventory_api.py`.
2. `POST /api/blank-preparations` with a valid body returns 201 and the row, and `inventory_categories.prepared` for that category increases by the quantity. It returns 400 `invalid_fields` with the exact messages of requirement 6 for each bad field, 400 `invalid_body` for an unknown key, 403 `missing_requested_with` without the header, 401 without a token and 403 without the permission. Verify with `pytest tests/api/test_inventory_api.py`.
3. `openapi.json` lists `/api/inventory` (get) and `/api/blank-preparations` (post), and `npm run gen:api:check` passes in `frontend/`. Verify with `pytest tests/api/test_openapi.py`.
4. `app/web/templates/inventory.html`, `app/inventory/routes.py` and `tests/web/test_inventory.py` do not exist. `rg -n "inventory\.inventory|inventory_alistado|INVENTORY_CATS" app tests` finds nothing.
5. Flask answers 404 to `GET /inventory` and `POST /inventory/alistado`. `landing_url({"inventory.manage"}) == "/inventory"`, and the Jinja nav still shows `href="/inventory"` to a user with `inventory.manage`. Verify with the `tests/web` tests of requirement 11.
6. `deploy/nginx/routes/inventory.conf` sends `location = /inventory` to `$front`. Verify with `pytest tests/test_nginx_conf.py`.
7. `frontend/src/features/shell/nav.ts` has the inventory entry with `legacy: false`.
8. `cd frontend && npx playwright test e2e/inventory.spec.ts` passes: a registered Alistamiento updates the stock card and the table without a reload, a field error shows under its field, and axe is clean in light and dark mode. `e2e/shell.spec.ts` still passes.
9. On `/inventory` (next dev, or the stack with a user holding `inventory.manage`):
   - Three Lámina cards and the ORNAMENTAL card, with a negative available marked in text and colour.
   - "Registrar alistamiento" opens the panel and sets a URL parameter, and a reload keeps it open.
   - A user without the permission sees "Sin permiso para esta pantalla".
10. `cd frontend && npm run lint && npm run typecheck && npm run test -- --run && npm run build` pass, and Storybook has stories for the components of requirement 23 (`rg -l "inventory" frontend/src/features/inventory --glob "*.stories.tsx"`).
11. `docs/WEB.md` has an "Inventory endpoints" table and no `/inventory/alistado` route row, `docs/FRONTEND.md` has an "Inventory" section, and `deploy/nginx/routes/README.md` lists `inventory.conf`.
12. The PR description has the "Review checklist" with 6 lines and the improvements list.

## Out of scope
- Low-stock alerts, thresholds or any new inventory rule. Any change to how `prepared`, `consumed`, `available` or `wasted` are computed. Using `initial_stock`.
- Editing or deleting past Alistamientos (so there is no Undo), and pagination, filters or search on the recent list.
- Changes to the /ingest ALISTAMIENTO flow or `process_rows`.
- A redirect for `/inventory/alistado` or any other Spanish URL.
- Schema changes or migrations.
- Migrating any other screen, or changing other domains' APIs.
- Using the 21st `check` or `create` tools, or copying 21st code or packages.
- Changing `factory/checks.sh` or `factory/config.json`.

## Assumptions
- **#132 is merged.** `app/pricing/api.py`, `prices.conf` and `docs/MIGRATION_PLAN.md` ("Done in #132") show it, so pricing is the pattern to copy, despite intake's note.
- **The API file is `app/inventory/api.py`, not `routes.py`.** The merged customers and pricing domains and `docs/WEB.md`, "Domain API pattern", use `api.py`.
- **One GET returns stock, categories and the recent list.** The issue names only these two endpoints (`docs/MIGRATION_PLAN.md`), so the recent list rides on `GET /api/inventory` rather than a new `GET /api/blank-preparations`.
- **Recent list limit 20, newest by `created_at`.** Intake said "a small fixed limit", and 20 fits one screen.
- **Quantity cap 100000, `prepared_by` cap 100 characters.** The INTEGER columns can overflow on recalc and answer 500. Real batches are far below 100000. It is a guard on bad input, not a business rule.
- **Category must match a stored value exactly.** The form only offers the three values. Today's form also offered categories found in rows, but the seeded table only ever holds these three (FK).
- **Fecha is prefilled with today (Bogota) on the client.** Today's form leaves it empty (stored NULL). A prefilled date fits the defaults rule and makes the list readable, and the user can still clear it.
- **The 201 returns only the created row, and the client invalidates `inventoryKeys`.** That is simpler than returning the recomputed stock, and it meets "updates without reloading".
- **The old help line and "Negativo ..." warning are reworded** to fit the UX copy rules (no em dash, no formula paragraph). The meaning is kept.
- **Page pattern Dashboard / Overview, with the form as a slide-over.** The user's main job on this URL is to glance at the stock. Registering is a short create that belongs in `SidePanel` (surfaces), with its state in the URL as intake asked.
