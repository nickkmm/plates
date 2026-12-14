STATUS: READY

# Build: Move prices to the API and a Next screen

## Summary
- Adds `GET /api/plate-type-prices` and `PUT /api/plate-type-prices/{plate_type}` in `app/pricing/` (schemas, service, api), with `openapi.json` and the typed client regenerated.
- Builds the Next `/prices` screen: plate-coloured type chips, "Sin tarifa", inline `MoneyInput` editing (Enter saves, Esc cancels), toast with Deshacer when there was a previous price.
- Switches the route: `deploy/nginx/routes/prices.conf` (`/prices` to Next, `/precios` 301), both nav configs at `/prices`, the Flask route, template and test deleted.
- Moves `retryUnlessClientError` to `src/lib/api/retry.ts`; docs updated. Draft PR #236.
- Round 2: on a phone the table keeps only the type and the price (the chip wraps), so the list and the open editor fit 375 px; the Precio header now ends above the figures.

## Design plan (frontend-design)
References (from the spec, 21st.dev, inspiration only): Editable Data Table (starc007, table frame and right-aligned money column), Table Edit (ruixen.ui, row-level edit affordance), Inline Edit Settings (felipemenezes098, Enter/Esc keyboard model and hint), Inline Edit (ebnsina, view/edit swap in place), Inline Edit (0xUrvish, pencil icon button with tooltip).

- **Colour:** only tokens: `card` table frame with `border`, `muted-foreground` for "Sin tarifa" and help, the plate tokens (`plate-particular`, `plate-public`, `plate-trailer`, `plate-ink`) for the chips, `primary` (brand yellow) for the one Guardar button, `danger` for the field error.
- **Type:** system stack; h1 600 via `PageHeader`; table text-sm; prices `tabular-nums`, right-aligned.
- **Layout (List / Index, Pattern 1):**
```
Precios
Precio sugerido para cada tipo de placa. Puedes cambiarlo en cada pedido.
+----------------------------------------------------------------------+
| Tipo de placa          |      Precio      | Actualizado | Actualizado por |
| [CARRO PARTICULAR]     |  $ 95.000  [ed]  | 10/12 10:42 | admin           |
| [REMOLQUE]             | Sin tarifa [ed]  |             |                 |
| [CARRO PUBLICO]        | [$    0][ok][x]  | ...                           |
|                        | El precio tiene que ser mayor que cero.         |
+----------------------------------------------------------------------+
```
  The price cell is a fixed 240 px box: a 144 px value box (shown price or input, both 44 px) plus a 92 px slot (edit button, or Guardar + Cancelar), so entering edit moves nothing.
- **Memorable element:** the type column reads like a rack of real plate samples (the `<Plate>` colours); everything else stays quiet: no badges, no extra copy, one yellow button only while editing.
- **Review against generic defaults:** no eyebrow labels, no middle-dot meta strings, no cards; the help line is the single allowed line and replaces the old em-dash sentence. Changed from a first idea of a separate "Acciones" column at the row end: Guardar/Cancelar would sit far from the field at 1280 px, so the actions live in the price cell's slot.

## Changes
- `app/pricing/schemas.py` (new): `PlateTypePriceOut`, `PlateTypePriceList`, `PlateTypePriceUpdate` (contract only, `extra="forbid"`), `PlateTypePricePath`.
- `app/pricing/service.py` (new): `parse_unit_price` (missing/null/blank, non-integer incl. bool and numeric strings, <= 0, > 9 999 999 999), `list_prices`, `update_price`, `PlateTypeNotFoundError`, `PriceValidationError(fields)`.
- `app/pricing/api.py` (new): the `pricing_api` APIBlueprint, `no-store`, hand-validated body (`invalid_body` for non-object or extra keys), whole-peso half-up `unit_price`, ISO `updated_at` (`model_dump(mode="json")`).
- `app/web/app.py`: registers `pricing_api_bp` (csrf exempt), drops `pricing_bp`, docstring. `app/pricing/__init__.py` docstring. `app/pricing/repository.py`: docstring mentions only. `app/web/navigation.py`: `("/prices", "Precios", "pricing.manage", ())`.
- Deleted `app/pricing/routes.py`, `app/web/templates/pricing.html`, `tests/web/test_pricing.py`; removed `TestPricing` from `tests/web/test_csrf.py`; `test_permissions.py`, `test_login.py`, `test_roles.py`, `test_role_admin.py`, `test_cash_summary.py` no longer request `/precios` (permission checks moved to `/usuarios` or `GET /api/plate-type-prices`, nav-link checks to `href="/prices"`).
- `tests/api/test_pricing_api.py`, `tests/core/test_pricing_service.py` (new); `tests/api/test_openapi.py` (operations, field error response); `tests/test_nginx_conf.py` (prices route and redirect).
- `openapi.json`, `frontend/src/lib/api/schema.d.ts` regenerated.
- `deploy/nginx/routes/prices.conf` (new), `deploy/nginx/routes/README.md`.
- `frontend/src/features/pricing/`: `api/` (key factory, `usePrices`, `useUpdatePrice` writing the saved row into the list cache), `context/price-editing-context.tsx`, `components/` (`prices-screen`, `prices-view` connected; `prices-table`, `price-cell`, `price-editor`, `plate-type-chip`, `prices-no-permission` presentational, with stories), `schemas.ts`, `index.ts`.
- `frontend/src/app/(app)/prices/` `page.tsx`, `loading.tsx` (header + 7 skeleton rows), `error.tsx`.
- Round 2: `frontend/src/features/pricing/hooks/use-wide-screen.ts` (new, md breakpoint via `matchMedia`); `prices-table.tsx` hides Actualizado and Actualizado por below md (`columnVisibility`) and gives the Precio header the cell's box and `px-3`; `price-cell.tsx` and `price-editor.tsx` use a 96 px price box and 192 px cell below md (144/240 from md up); `plate-type-chip.tsx` wraps and drops tracking below md; `e2e/prices.spec.ts` 375 px test; `test/pricing.test.tsx` wide and phone column tests; `docs/FRONTEND.md` phone layout.
- `frontend/src/lib/api/retry.ts` (moved from customers; customers hooks import it).
- `frontend/src/features/shell/nav.ts` (`prices`, `/prices`, `legacy: false`), `frontend/test/shell-nav.test.ts`, `frontend/test/pricing.test.tsx`, `frontend/e2e/prices.spec.ts`.
- Docs: `docs/WEB.md`, `docs/FRONTEND.md`, `docs/MIGRATION_PLAN.md`, `docs/DATABASE.md`, `docs/DOMAINS.md`, `README.md`.

## Acceptance criteria
1. [x] GET as admin: 200, 7 items in `PLATE_TYPES` order, nulls: `TestList::test_lists_every_plate_type_in_order_with_nulls_on_an_empty_table` passed (`factory/bin/gate 039-move-prices-to-the --quick tests/api/test_pricing_api.py ...`, 201 passed).
2. [x] Point of sale 200, production 403, no token 401: `TestList::test_point_of_sale_may_read`, `test_production_is_403`, `test_no_token_is_401` passed.
3. [x] PUT `CARRO%20PARTICULAR` 95000: 200, `unit_price: 95000`, `updated_by` = admin, later GET shows it: `TestUpdate::test_sets_the_price` passed.
4. [x] 0, blank, null, "abc" (plus 1.5, true, "95000", negative, too high, missing): exact `fields.unit_price` messages: `test_a_bad_price_is_400_invalid_fields` (11 cases) passed.
5. [x] PUT as production 403, without X-Requested-With 403 `missing_requested_with`, unknown type 404: passed (also point of sale 403, no token 401).
6. [x] `openapi.json` has both operations; `tests/api/test_openapi.py` passed; `npm run gen:api:check`: "src/lib/api/schema.d.ts matches openapi.json."
7. [x] The three files are deleted; `grep -rn "/precios" app tests frontend/src` finds nothing (exit 1). (In Git Bash, `rg "/precios"` gets its argument rewritten to a Windows path by MSYS, so grep was used.)
8. [x] `prices.conf`: `location = /prices { proxy_pass $front; }`, `location = /precios { absolute_redirect off; return 301 /prices; }`, no `proxy_set_header`; `tests/test_nginx_conf.py` passed and `nginx -t` with `nginx:1.30.8-alpine` and the repo config: "syntax is ok / test is successful".
9. [x] `nav.ts` entry `href: "/prices"`, `legacy: false`; `navigation.py` has `"/prices"`; `npx vitest --run`: 170 passed.
10. [x] `PORT=5490 npx playwright test e2e/prices.spec.ts`: edit inline, Enter, toast, Deshacer, old price shown; axe clean light and dark on the list and with the editor open (4 passed; shell and customers specs also pass, 21 total).
11. [x] On `next dev` (port 5490, API stubbed in Playwright): screenshots show 7 rows, coloured chips, "Sin tarifa" for unpriced types; Esc restores without a request and 0 shows "El precio tiene que ser mayor que cero." under the field (e2e test 2); saving a type with no price shows a toast without Deshacer (Vitest "offers no Undo when the type had no price").
12. [x] No `pricing.manage`: "Sin permiso para esta pantalla" (Vitest "tells a user without pricing.manage they have no permission"); the sidebar filters entries by permission (`visibleNavGroups` tests in `shell-nav.test.ts`).
13. [x] `npm run lint` (boundaries included), `npm run typecheck`, `npm run build` pass; pricing imports nothing from customers; `retryUnlessClientError` is in `src/lib/api/retry.ts`.
14. [x] `docs/WEB.md` has "Pricing endpoints" and no `/precios` route row; `docs/FRONTEND.md` has "Prices (`/prices`)"; `MIGRATION_PLAN.md` marks pricing done (#132); `deploy/nginx/routes/README.md` describes `prices.conf`.
15. [x] PR #236 has the "Review checklist" (6 points with how each was verified) and "Improvements over the issue and docs".

## UX audit
```text
# UX audit
Scope: /prices (frontend/src/features/pricing/*, src/app/(app)/prices/*)
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass  No banned anti-aesthetics: tokens only, no gradients/glass, no eyebrows or middle dots.
2 pass  Single-field edit is inline, no modal or slide-over.
3 pass  Reserved box: the next row's bounding box is identical before/after entering edit
        at 1280 (x 289, y 334.5, 958x61); at 375 only the table's own horizontal scroll moves
        to keep the focused input in view (row size and y unchanged).
4 n/a   No destructive action (clearing a price is out of scope).
5 pass  Verb-first labels (Editar precio, Guardar, Cancelar, Reintentar, Deshacer); errors say
        what to fix, no blame.
6 pass  Validation on blur leaving the editor and on save; never while typing; cleared on the
        next keystroke (Vitest "checks the price when focus leaves the editor, not while typing").
7 pass  No new animation; the Button spinner has motion-reduce:animate-none.
8 pass  List / Index (Pattern 1): PageHeader + one help line + bordered table frame.
9 pass  document scrollWidth == clientWidth at 375 and 1280; shell chrome collapses at 375;
        edit, Guardar and Cancelar are 44x44.
10 pass Screenshots show a framed L1 table, primary content at body size, resting affordance
        (pencil button per row).

## Visual
Screenshots: scratchpad/shots/list-{light,dark}-{375,1280}.png, edit-{light,dark}-{375,1280}.png
60-30-10: neutral background/card ~85%, plate chips ~10%, yellow Guardar only while editing.
Glyph / paint issues: none seen.

## Domain skills
surfaces     pass  inline edit, Enter/Esc, no shift (gate 3)
keyboard     pass  every control is a button/input; visible ring; focus back to the trigger on
                   save and Esc (Vitest + e2e toBeFocused)
forms        pass  blur-first, clears on keystroke; Guardar disabled only while the request runs
                   (spec requirement)
labels       pass  input aria-label "Precio de <TIPO>" under the visible column header "Precio"
errors       pass  API messages verbatim, under the field; others as toast with the API message
verbs        pass  see gate 5
loaders      pass  7 skeleton rows in the frame; spinner in Guardar while saving
empty-states n/a   the list is always the 7 plate types
viewports    pass  gate 9; table scrolls inside its frame
motion       pass  gate 7
icon-buttons pass  icon-only buttons have aria-label and a tooltip (Guardar/Cancelar with Enter/Esc kbd)
colour-palette, typography, spacing, anti-slop pass (screenshots)
page-patterns pass Pattern 1
defaults, transitions, reduced-motion n/a (no defaults, overlays or animation added)

## Fixes applied
- Added blur validation (forms hard rule) to the editor.
- Rebuilt the columns once with a feature context: a rebuilt column remounted the editor and lost
  the typed value after an error.

## Unproven
- Real backend round trip in the browser (the e2e stubs the API; the API itself is covered by
  tests/api/test_pricing_api.py against Postgres).
```

### Round 2 evidence
- 375 px (Playwright on `next dev`, port 5490, light and dark): page scrollWidth 375 = clientWidth; table frame scrollWidth 341 = clientWidth 341 in the list and with the editor open and its error shown; the next row's box is identical before and after entering edit (x 17, y 350.5, 345.8x67). Screenshots: scratchpad `shots2/list-light-375.png`, `edit-dark-375.png`.
- Precio header alignment: the header label's right edge equals the price figures' right edge (250 = 250 at 375 px, 717.95 = 717.95 at 1280 px).
- 1280 px unchanged: all four columns, no shift (x 289, y 334.5 before and after).

## Validation
- `factory/bin/gate 039-move-prices-to-the --quick tests/api/test_pricing_api.py tests/core/test_pricing_service.py tests/api/test_openapi.py tests/web/test_permissions.py tests/web/test_login.py tests/web/test_roles.py tests/web/test_role_admin.py tests/web/test_csrf.py tests/web/test_cash_summary.py tests/core/db/test_pricing.py`: ruff, mypy, 201 passed.
- `factory/bin/gate 039-move-prices-to-the --quick tests/test_nginx_conf.py`: 10 passed.
- `docker run ... nginx:1.30.8-alpine nginx -t`: passed.
- `cd frontend && npm run lint && npm run typecheck && npx vitest --run && npm run build && npm run gen:api:check`: all passed (170 tests).
- `PORT=5490 npx playwright test e2e/prices.spec.ts e2e/shell.spec.ts e2e/customers.spec.ts`: 21 passed.
- `agent-browser` is not installed on this machine, so the page checks used Playwright screenshots on `next dev` (port 5490) instead; the dev server was Playwright's own and stopped with it.

- Round 2: `npm run lint`, `typecheck`, `npx vitest --run` (171 passed), `npm run build`, `PORT=5490 npx playwright test e2e/prices.spec.ts e2e/shell.spec.ts` (17 passed, including the new 375 px test): all passed.

## Log
### Round 1
Built the spec: pricing API and its tests, nginx route and redirect, the `/prices` screen with stories, Vitest and Playwright tests, the nav switch, the Flask route and template removal with the dependent Flask tests updated, the shared retry helper and the docs. Found and fixed during the build: Flask's `jsonify` would write `updated_at` as an RFC 822 date (now ISO via `mode="json"`); rebuilding the DataTable columns remounted the editor (now static columns plus a feature context); added blur validation after the UX audit. Opened draft PR #236.

### Round 2
Gate passed (checks.sh, 1998 tests). Reviews: code, security and UX PASS; UI CHANGES with 3 findings:
1. Table wider than 375 px (Precio clipped, Actualizado columns off-screen): below md the Actualizado and Actualizado por columns are hidden (`useWideScreen` + `columnVisibility`), the plate chip wraps and drops its tracking, and the price box is 96 px (cell 192 px). The frame now measures 341/341 at 375 px; edit buttons stay 44 px. New e2e test asserts it.
2. Editor and its error clipped at 375 px: with the room from 1, the field, Guardar, Cancelar and the full error message are in the viewport (e2e `toBeInViewport({ ratio: 1 })` on the error and Cancelar).
3. Precio header 12 px off the figures: the header span now has the cell's box width and `px-3`; measured right edges match exactly at 375 and 1280 px.
Notes not changed: the chip's arbitrary values (border, radius, tracking) mirror `<Plate>`, which uses the same ones, so they stay; the code review's note that CLAUDE.md still lists `app/pricing/` among the domains with `routes.py` is left for the owner, since builders don't edit CLAUDE.md; the security note about the `permission_required` docstring (one code) is outside this change's scope.
