STATUS: READY

# Build: Move inventory and blank preparation to the API and a Next screen

## Summary
- New JSON API in `app/inventory/`: `GET /api/inventory` and `POST /api/blank-preparations`, with service-level validation and the exact messages from the spec.
- The Jinja `/inventory` page, its blueprint, template and tests are deleted. nginx sends `/inventory` to Next, and the nav points at the literal path.
- New Next `/inventory` screen (Dashboard / Overview): stock cards, the ORNAMENTAL card, "Alistamientos recientes", and a `SidePanel` form whose open state is `?registrar=1`.
- The docs are updated (WEB, FRONTEND, DOMAINS, ARCHITECTURE, MIGRATION_PLAN, LOCAL_DEVELOPMENT, README, CLAUDE.md, the nginx README). Draft PR #237.

## Design plan (frontend-design)
- **References (from the spec):** Stocks Dashboard (a row of metric cards above one bordered table), Progress Card (one thin bar with the numbers next to it), card-10 (a plain large number with a short label), Inventory Table (a state as text plus colour, a restrained frame).
- **Colour (tokens only):** `canvas` page, `card` surfaces with `border`, `foreground` numbers and bar fill, `muted` bar track, `danger` only for negative stock and over 100 %, `primary` (brand yellow) only on "Registrar alistamiento".
- **Type:** the system stack. The available number is the hero (text-4xl, weight 600, tabular figures), the category is a small 600 heading, the rest is text-sm. No all-caps labels: only the stored category values are in capitals.
- **Layout:**
```
Inventario                                  [Registrar alistamiento]
Disponible es lo alistado menos lo consumido.
+-CARRO PART.-+ +-MOTO PART.--+ +-PÚBLICO-----+ +- - ORNAMENTAL - -+
| 8           | | -6          | | 28          | | 1                 |
| disponible  | | disponible  | | disponible  | | placa hecha       |
| ====----    | | ! Faltan... | | ==------    | +- - - - - - - - - -+
| 95 % cons.  | | 0 % cons.   | | 30 % cons.  |
| Alistado 160| | ...         | | ...         |
+-------------+ +-------------+ +-------------+
Alistamientos recientes
[ Fecha | Categoría | Cantidad | Alistado por | Registrado ]
```
  Left-aligned, numbers right-aligned in the table. One column at 375 px, two from sm, four from xl.
- **The one memorable element:** the large available number on each card, in red with a written cue when it is negative. Everything else stays quiet. The ORNAMENTAL card has a dashed frame (kept from today), which says it is a counter and holds no material.
- **Review against the generic tells:** no eyebrows, no gradients, no middle-dot meta strings and no arrows. The cards are not a SaaS kit: the ORNAMENTAL card is visibly different, and the cards encode real per-material data. After the first screenshot I moved the three stats from columns to label/value rows, because the columns collided at 1280 px.

## Changes
- `app/inventory/api.py` (new): `APIBlueprint inventory_api` under `/api`, no-store `after_request`, `GET /inventory` and `POST /blank-preparations` (contract-only body, `invalid_body` for a non-object body, an unknown key or a non-string `prepared_by`, `invalid_fields` from the service), both behind `inventory.manage`.
- `app/inventory/schemas.py` (new): `InventoryMaterialOut`, `BlankPreparationOut`, `InventoryOut`, `BlankPreparationCreate` (extra=forbid).
- `app/inventory/service.py` (new): the message constants, `BlankPreparationValidationError(fields)`, `parse_blank_preparation` (every bad field at once), `inventory_overview` and `create_blank_preparation` (insert plus `recalc_inventory`; the route commits).
- `app/inventory/repository.py`: `insert_blank_preparation` now ends with `RETURNING ...` and returns the row; new `recent_blank_preparations(conn, limit)`. The /ingest caller is unchanged.
- `app/inventory/__init__.py`: docstring updated.
- `app/web/app.py`: registers `inventory_api_bp` (csrf exempt) and drops the old blueprint; docstring updated.
- Deleted: `app/inventory/routes.py`, `app/web/templates/inventory.html`, `tests/web/test_inventory.py`. `INVENTORY_CATS` removed from `app/web/helpers.py`.
- `app/web/navigation.py`: `("/inventory", "Inventario", "inventory.manage", ())`.
- `openapi.json`, `frontend/src/lib/api/schema.d.ts`: regenerated.
- Tests: new `tests/api/test_inventory_api.py` and `tests/core/test_inventory_service.py`. `tests/api/test_openapi.py` lists the two operations and the POST's 400. `tests/web/test_permissions.py` (new `TestInventoryScreenIsNext` with landing_url and the Flask 404s; the custom-role, admin and several-roles tests now use `/api/inventory`, and the nav `href="/inventory"` is checked on `/records`), `test_roles.py` and `test_role_admin.py` use the API, and the `/inventory/alistado` case is dropped from `test_csrf.py` (the other Jinja forms there already cover CSRF). `tests/test_nginx_conf.py` has `test_inventory_is_routed_to_next`.
- `deploy/nginx/routes/inventory.conf` (new) and the README in that folder.
- Front end: `frontend/src/features/inventory/` (`api/` keys and hooks, `schemas.ts` with Zod and the API's messages, components `inventory-screen`, `inventory-view`, `inventory-no-permission`, `stock-cards`, `stock-card`, `consumption-bar`, `ornamental-card`, `blank-preparations-table`, `blank-preparation-panel`, `blank-preparation-form`, `blank-preparation-fields`, `blank-preparation-form-footer`, `form-field`, and stories), routes `src/app/(app)/inventory/{page,loading,error}.tsx`, `nav.ts` inventory set to `legacy: false`, `test/inventory-schema.test.ts`, `e2e/inventory.spec.ts`. In `test/shell-nav.test.ts` and `test/shell.test.tsx` the legacy full-page-load palette case now uses "Tablero".
- Docs: `docs/WEB.md` (the Next row for `/inventory` replaces the two Flask rows, the template row is removed, and there is a new "Inventory endpoints" table), `docs/FRONTEND.md` ("Inventory (`/inventory`)" with lessons), `docs/MIGRATION_PLAN.md` (item 3 done), `docs/DOMAINS.md`, `docs/ARCHITECTURE.md`, `docs/LOCAL_DEVELOPMENT.md`, `README.md`, `CLAUDE.md`. The last two also had stale pricing `routes.py` text next to the inventory text, which is fixed too.

## Acceptance criteria
1. [x] GET /api/inventory as admin returns 200 with items (3), ornamental_count, categories, recent_blank_preparations and no-store; 401 without a token, 403 for production and point_of_sale. Evidence: `TestInventory` in tests/api/test_inventory_api.py, passing in the quick gate (272 passed).
2. [x] POST /api/blank-preparations: 201 with the row and `inventory_categories.prepared` raised by the quantity; every message of requirement 6 (parametrized), `invalid_body` (non-object, unknown key), `missing_requested_with`, 401 and 403. Evidence: `TestCreate`, passing.
3. [x] openapi.json lists both operations; `npm run gen:api:check` prints "src/lib/api/schema.d.ts matches openapi.json."; tests/api/test_openapi.py passes.
4. [x] The three files don't exist (`ls` reports them missing), and `rg -n "inventory\.inventory|inventory_alistado|INVENTORY_CATS" app tests` finds nothing.
5. [x] Flask 404s for `GET /inventory` and `POST /inventory/alistado`; `landing_url({"inventory.manage"}) == "/inventory"`; an inventory-only user's `/` redirects to `/inventory`; the Jinja nav on `/records` shows `href="/inventory"` (TestSeveralRoles). All in tests/web/test_permissions.py, passing.
6. [x] `deploy/nginx/routes/inventory.conf` has only `location = /inventory { proxy_pass $front; }`; `test_inventory_is_routed_to_next` passes.
7. [x] nav.ts inventory entry has `legacy: false`; test/shell-nav.test.ts asserts it.
8. [x] `PORT=5500 npx playwright test e2e/inventory.spec.ts e2e/shell.spec.ts`: 21 passed. The spec covers a registered Alistamiento updating the MOTO card from -6 to 44 and adding the table row with no reload (a window marker survives), a 400 field error under Cantidad, and axe clean in light and dark (screen and open form).
9. [x] Seen in screenshots (next dev, API stubbed): three Lámina cards and ORNAMENTAL, MOTO PARTICULAR at -6 in red with "Faltan alistamientos por registrar". "Registrar alistamiento" sets `?registrar=1` and a reload keeps the panel open (e2e "a reload keeps the form open"). A user without the permission sees "Sin permiso para esta pantalla" (e2e).
10. [x] `npm run lint`, `typecheck`, `test -- --run` (28 files, 193 tests) and `build` pass. Stories: stock-card, ornamental-card, stock-cards, blank-preparations-table, blank-preparation-form and inventory-no-permission `.stories.tsx` in frontend/src/features/inventory/components. `npm run storybook:a11y -g Inventory`: 40 passed.
11. [x] docs/WEB.md has "Inventory endpoints" and no `/inventory/alistado` route row, docs/FRONTEND.md has "Inventory (`/inventory`)", and deploy/nginx/routes/README.md lists `inventory.conf`.
12. [x] The PR #237 description has the "Review checklist" (6 points) and the improvements list.

## Validation
- `factory/bin/gate 040-move-inventory-and-blank --quick tests/api/test_inventory_api.py tests/core/test_inventory_service.py tests/api/test_openapi.py tests/test_nginx_conf.py tests/web/test_permissions.py tests/web/test_roles.py tests/web/test_role_admin.py tests/web/test_csrf.py tests/core/db/test_inventory.py tests/core/test_ingestion.py tests/web/test_login.py tests/web/test_public_routes.py`: ruff, mypy and 272 tests pass. The first run had one ruff I001 (a blank line after the imports), which is fixed.
- `cd frontend && npm run lint && npm run typecheck && npm run test -- --run && npm run gen:api:check && npm run build`: pass. The first vitest run failed in test/shell.test.tsx because its palette case used Inventario as the legacy full-page entry. It now uses Tablero.
- `PORT=5500 npx playwright test e2e/inventory.spec.ts e2e/shell.spec.ts e2e/prices.spec.ts e2e/customers.spec.ts`: 31 passed.
- `npm run build-storybook && STORYBOOK_PORT=5501 npx playwright test --config playwright.storybook.config.ts -g Inventory`: 40 passed.

## UX audit
```text
# UX audit
Scope: /inventory (frontend/src/features/inventory/**, src/app/(app)/inventory/**)
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no banned aesthetics (no glass, gradients, eyebrows or middle dots; solid yellow primary button).
2 pass: the create form is a slide-over (SidePanel), not a modal.
3 n/a: no inline rename.
4 n/a: no destructive action (the API has no delete).
5 pass: verb-first labels ("Registrar alistamiento", "Cancelar", "Reintentar"); errors say what to do and never blame.
6 pass: RHF mode onTouched (validates on blur, then revalidates on change, so a fixed field clears); e2e checks the empty-submit messages.
7 pass: no new motion; the shared SidePanel's animations only.
8 pass: page pattern Dashboard / Overview (header and primary action, metric cards, supporting table).
9 pass: e2e checks scrollWidth <= clientWidth at 375 px; the shell collapses the sidebar; buttons are h-11, and the info button has a 44 px hit area (after:-inset-3).
10 pass: in the screenshots, the table has its L1 frame and the cards have borders on the canvas; available is the largest text.

## Visual
Screenshots (scratchpad): inv-375-light.png, inv-375-dark.png, inv-1280-light.png, inv-1280-dark.png and the matching -panel.png files.
60-30-10: canvas/card neutrals about 85 %, ink text and bars about 12 %, yellow primary plus red danger under 5 %.
Glyph and paint issues: at 1280 px the three stat columns collided ("ConsumidoDesperdicio"). Fixed by stacking label/value rows, and re-shot.

## Domain skills
anti-slop pass | colour-palette pass (tokens only) | typography pass (one hero size, weights 600/400) | spacing pass (4/8 gaps) | viewports pass | page-patterns pass | forms pass (blur-first, kept values, disabled while pending) | labels pass (visible labels; the select placeholder "Sin elegir" only states the empty value) | errors pass | verbs pass | keyboard pass (focus returns to the trigger, checked in e2e; the info button is focusable with a ring) | surfaces pass | loaders pass (skeleton cards and rows, announced once) | empty-states pass ("Sin alistamientos todavía" plus an action) | defaults pass (date defaults to today) | motion/transitions/reduced-motion n/a (no new motion) | icon-buttons pass (the info button has an aria-label and a tooltip)

## Fixes applied
The stats moved from columns to rows (the collision at 1280 px).

## Unproven
None. The Next dev "Cache disabled" badge in the screenshots is a dev-only overlay.
```

## Log
### Round 1
- Built the whole spec: the API, the Jinja deletion, routing, the screen, tests and docs.
- Choices the spec left open:
  - A non-string `prepared_by` answers `invalid_body`, since the spec has no message for it.
  - Cards are hidden on a load error, and the table shows the error with "Reintentar".
  - `StockCards` has its own story too.
- Fixed one ruff import-spacing error and one existing vitest palette test that relied on inventory being legacy.
- The first commit accidentally picked up the staged deletions. I reset it (before any push) and split the work into the intended commits.
- Pushed `factory/040-move-inventory-and-blank` and opened draft PR #237.
