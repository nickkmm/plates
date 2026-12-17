STATUS: READY

# Build: Orders list in Next with a read-only panel, and the Jinja records list retired

## Summary
- `/orders` is now a Next screen: a DataTable over `GET /api/orders` with every filter in the URL (nuqs), *Exportar a Excel*, *Buscar por archivo* and a read-only side panel at `?order=<id>` with one *Editar pedido* link.
- The Ctrl+K palette gains a "Pedidos" source (`records.view`, from 3 characters) that opens an order's panel.
- nginx `orders.conf` and `next.config.ts` route `/orders` to Next and 301 `/records` and `/records/<digits>`; the shell nav entry is `/orders`, `legacy: false`.
- Flask keeps bridges only: `GET /records/<id>/edit` (with a new *Eliminar pedido* form), its save, `/records/delete` and `GET/POST /records/search-pdf`; `records.html`, `_orders_table.html`, `GET /records` and `GET /records/<id>` are gone and every link is re-pointed.
- Round 3 merged `origin/main` (#250 to #262) and resolved the conflicts, fixed the wrong message on *Buscar por archivo*, and pointed the remaining old links at the Next screens. PR #255 is mergeable: https://github.com/nickkmm/plates/pull/255
- One Playwright test outside this feature fails on `next dev` (`roles.spec.ts`, a dev-tools badge covers a link); see Validation.

## Design plan (frontend-design)
- **Subject:** an internal order ledger for point-of-sale and production staff in a Colombian plate shop; its main job is "find an order fast and check what it holds".
- **Colour:** the project tokens only (`bg`, `surface`, `border`, `text`/`text-muted`, `info` for links, status tones from `StatusBadge`, the yellow plate token for `<Plate>`); no new hex values. Light and dark from the existing theme.
- **Type:** the system font stack and the existing scale (page title, 14px table body, 12px meta); tabular figures for totals.
- **Layout:** the locked page-patterns **List / Index** with a right slide-over, as `/customers` and `/production` (list view):
  ```
  Pedidos                                  [Buscar por archivo]
  [search............] [Filtros] [Exportar a Excel] [Limpiar filtros]
  Cliente | Fecha | Forma de pago | Estado          (when open)
  +---------------------------------------------------------+
  | Fecha | N.º | Cliente | Ciudad | Placas | Total | ... |  -> panel "Pedido 4127"
  +---------------------------------------------------------+
  2 pedidos
  ```
  Left-aligned, numbers right-aligned.
- **Memorable element:** the panel's plate chips (`<Plate>` in the plate yellow) and the Producción timeline; everything else stays quiet.
- **21st.dev references (from the spec):** data-table with filter toolbar and a detail sheet; used for structure only (toolbar, drawer sections), not visual style.
- **Review against the brief:** no cards grid, no gradients, no eyebrows; the plan reuses the existing customers/production patterns, which is the brief's requirement (one screen family).

## Changes
- `app/orders/routes/records.py`: list and detail routes removed; `GET /records/<id>/edit` (unknown id -> `/orders`); save redirects to `/orders?order=<id>`, delete to `/orders`; new `GET /records/search-pdf`; POST renders `records_search_pdf.html`.
- `app/web/templates/record_detail.html`: back links to `/orders?order=<id>` ("← Volver a Pedidos"); separate *Eliminar pedido* form (`records.delete`, CSRF, confirm naming the order and plate count).
- `app/web/templates/records_search_pdf.html` (new); `records.html`, `_orders_table.html` deleted.
- `declaration_detail.html`, `ingest.html`: links to `/orders?order=<id>`; `app/web/navigation.py`: "Pedidos" -> `/orders`.
- Docstrings in `app/web/app.py`, `app/orders/__init__.py`, `app/orders/routes/__init__.py`, `app/orders/repository/orders.py`.
- `deploy/nginx/routes/orders.conf` (new) + `tests/test_nginx_conf.py`.
- `frontend/src/features/orders/` (new): schemas and URL state, query hooks, palette source, screen, view, filters, table, panel sections, stories and fixtures.
- `frontend/src/features/production/index.ts`: exports `PRODUCTION_STATUSES`; the badge tones are main's `STATUS_TONES`.
- `app/dashboard/service.py`, `cash-summary/components/missing-price-notice.tsx`, `orders/components/order-timeline.tsx`, `orderHref` in `orders/schemas.ts`: links to `/orders?order=<id>` and `/production?order=<id>`.
- `frontend/src/app/(app)/orders/{page,loading,error}.tsx`, `(app)/layout.tsx` (mounts `OrderCommandSource`), `features/shell/nav.ts` and its stories, `next.config.ts` redirects.
- Tests: `tests/web/test_records.py`, `test_records_search_pdf.py` and the files that hit `/records`; `frontend/test/orders*.test.ts(x)`, `shell-nav.test.ts`; `frontend/e2e/orders.spec.ts` (new), `login.spec.ts`.
- Docs: `docs/FRONTEND.md` ("Orders (`/orders`)", palette), `docs/WEB.md`, `deploy/nginx/routes/README.md`, `README.md`, `docs/PRODUCTION.md`, `docs/MIGRATION_PLAN.md`, `CLAUDE.md`.

## Acceptance criteria
1. [x] Filters live in the URL: `npx playwright test e2e/orders.spec.ts` "the filters go to the URL and the API, and survive a reload" passes (from/to/payment_method in URL and the stub's request, restored after reload).
2. [x] Export: "Exportar a Excel downloads the export with the same filters" passes; request to `/api/orders/export.xlsx` with the same filters, suggested name ends in `.xlsx` (link has `download="pedidos.xlsx"`; the API's Content-Disposition wins in production).
3. [x] Old detail URL: "an old order URL opens its panel on /orders" passes (`/records/42` -> `/orders?order=42`, "Pedido 4127").
4. [x] Ctrl+K: "Control+K finds an order by plate and opens its panel" passes.
5. [x] axe: light and dark runs on `/orders` with the panel open pass with no violations.
6. [x] Panel contents: `OrderPanelBody` stories (full, voided, no customer, legacy delivery, loading, not found, error) and `test/orders.test.tsx` (sections, plate badges, one *Editar pedido* link to `/records/42/edit`, no inputs); screenshots below.
7. [x] No permission: Playwright "a user without records.view sees Sin permiso and no Pedidos in the palette" passes; also a Vitest case.
8. [x] nginx file: `orders.conf` as specified; `tests/test_nginx_conf.py` passes (gate --quick).
9. [x] Removed pages: both templates gone (`ls` fails); the spec's grep over `app` prints nothing; `TestRemovedPages` asserts 404/405.
10. [x] Edit page: `TestRecordEditRoute`, `TestDeleteButton`, save/delete redirect and delivered-guard tests in `tests/web/test_records.py` pass.
11. [x] Search by file: `tests/web/test_records_search_pdf.py` passes, including the GET form, `/orders?order=` links and the new `TestNoPlatesMessage`.
12. [x] Re-pointed links: `test_declarations.py` and `test_ingest.py` assert `/orders?order=<id>` and pass; `cash_summary.html` was deleted on main, and its Next replacement links there too (`test/cash-summary.test.tsx`); nav test asserts "Pedidos" -> `/orders`.
13. [x] Shell nav: `nav.ts` entry `href: "/orders", legacy: false`; `test/shell-nav.test.ts` passes.
14. [x] Redirects in Next: `next.config.ts` has both permanent redirects; exercised by AC 3.
15. [x] No API change: `openapi.json` and `schema.d.ts` untouched; `npm run gen:api:check` -> "matches openapi.json".
16. [x] Docs: all seven files updated (commit 177c198); no doc describes `GET /records` as the list.
17. [x] PR body: #255 has "Review checklist" (6 points with verification), "Improvements over the issue and docs" (3 with reasons) and the parity list.

## Validation
Round 3, on the merged code (HEAD 6d20930):
- `factory/bin/gate 058-build-the-orders-list --quick` (ruff, mypy, pytest) on `tests/web`, `test_dashboard_api`, `test_orders_api`, `test_orders_edit_api`, `test_plate_lookups_api`, `test_openapi`, `test_auth_api`, `test_users_api`, `test_nginx_conf`: PASS, 986 passed. The rest of the Python suite was not run by hand.
- `npm run lint`, `typecheck`, `gen:api:check`, `build`: PASS.
- `npx vitest --run`: 461 passed in the last run. Earlier full runs, with other jobs loading the machine, had `test/boundaries.test.ts` time out at its 5 s limit (its first case took 12 to 14 s); alone it takes about 2 s. Not changed here, but it can fail the gate on a busy machine.
- `PORT=5680 npx playwright test` (every spec): 98 passed, 5 skipped (`login.spec.ts` needs the full stack), **1 failed**: `roles.spec.ts:126` "a role created here, assigned in /users...". It fails every time: at 1280x720 the Next dev tools badge covers "Usuarios", the last sidebar link. With a 1000 px high viewport (temporary config, not committed) the whole file passes. The spec and the sidebar layout come from main; I did not run it on main itself, and left the spec alone as out of scope.
- `factory/checks.sh`: left to the Stop hook.

## UX audit
```text
# UX audit
Scope: /orders (list, filters, side panel), the palette source; Flask record_detail.html delete form, records_search_pdf.html
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass - no banned aesthetics (tokens only, no gradients/glass/cartoons)
2 pass - read-only detail is a slide-over (SidePanel), not a modal
3 n/a - no single-field rename
4 pass - delete lives on the edit page; confirm names the order and plate count ("¿Eliminar el pedido 4127 (3 placas)?"), button "Eliminar pedido"
5 pass - Exportar a Excel, Buscar por archivo, Editar pedido, Limpiar filtros, Reintentar; no user blame
6 n/a - no validated input (filters only)
7 pass - only SidePanel's existing transform/opacity motion, reduced-motion via the shared component
8 pass - List / Index with a right slide-over, as /customers
9 pass - scrollWidth == clientWidth at 375 and 1280 (light and dark); sidebar collapses to the menu button at 375; table scrolls inside its frame; panel links raised to 44px
10 pass - table has the L1 surface and hairlines; order number link-coloured as the row affordance; search has a leading icon and the visible placeholder plus aria-label; all screenshots look finished

## Visual
Screenshots (scratchpad): list-light-1280.png, list-light-375.png, list-dark-1280.png, list-dark-375.png, panel-light-1280.png, panel-light-375.png, panel-dark-1280.png, panel-dark-375.png in C:/Users/nicol/AppData/Local/Temp/claude/s/196876661307/scratchpad/
60-30-10: neutral surfaces ~60, text/borders ~30, accent (info links, plate yellow, status tones) ~10
Glyph / paint issues: none (the "Cache disabled" pill is the next dev overlay, not the app)

Round 3: retaken after the merge at 375 and 1280 px, light and dark, in C:/Users/nicol/AppData/Local/Temp/claude/s/808439801740/scratchpad/ (list-*.png, panel-*.png); no page overflow, and "Ver en Producción" opens /production?order=42. No layout changed this round, so the audit below was not redone.

## Domain skills
forms | n/a | no form with validation in Next; Flask delete form is a single button
labels | pass | Cliente, Fecha, Forma de pago, Estado have visible labels; search has aria-label + icon (matches /customers pattern)
errors | pass | load error "No pudimos cargar los pedidos." with Reintentar; not-found panel names the order
verbs | pass | every action verb-first, sentence case
keyboard | pass | rows open with Enter, SidePanel traps and restores focus, Esc closes; axe clean
viewports | pass | see gate 9
loaders | pass | skeleton rows in the table and the panel; route loading.tsx skeleton
empty-states | pass | "Todavía no hay pedidos" and filtered empty with Limpiar filtros
surfaces | pass | detail in slide-over; edit is a page (multi-field); delete confirmed by name
motion / reduced-motion / transitions | pass | no new motion
colour-palette / typography / spacing / anti-slop | pass | from screenshots; tokens and scale of existing screens
page-patterns | pass | List / Index
icon-buttons | n/a | toolbar keeps labelled buttons like /customers and /production
defaults | n/a | no form defaults

## Fixes applied
- "Ver en Producción" and the declaration link: inline-flex min-h-11 (44px hit area) - commit 33c8b47

## Unproven
- none
```

## Log
### Round 1
- Built the Flask bridges and removed the Jinja list (4b9c1f9), the nginx route and its test (b3be6be), the Next orders feature (8d35506), the nav/redirect switch (a838c74), the hit-area fix from the UX audit (33c8b47) and the docs (177c198).
- Playwright fixes during the round: the date button selector `/^Fecha:/` (clashed with the table header); the export stub could not intercept the browser download, so the spec checks the request URL and the link gives `download="pedidos.xlsx"`; waited for the shell before pressing Ctrl+K on a cold page.
- Pushed `factory/058-build-the-orders-list` and opened draft PR #255.
### Round 2
- Gate failure (924 passed, 1614 errors, no failed tests): setup errors reading "Postgres test database not reachable at 127.0.0.1:5433" with `TEST_REQUIRE_DB=1`. The database was still starting, so this was the environment, not the branch.
- Reran ruff, mypy and the full pytest suite with Postgres up: 2538 passed. No code change, no new commit; HEAD is still 177c198 and is pushed.
- Not addressed: `origin/main` moved on (#252, #253, #250, #254) and a trial merge (`git merge-tree`, nothing written) conflicts in 8 files: `CLAUDE.md`, `README.md`, `docs/WEB.md`, `frontend/test/shell-nav.test.ts`, `tests/web/test_login.py`, `tests/web/test_permissions.py`, and `app/web/templates/cash_summary.html` and `tests/web/test_cash_summary.py` (both deleted on main, modified here). These have to be resolved, and the checks rerun, before the PR can merge.
### Round 3
Feedback 1, point by point:
1. Merged `origin/main` (d585c6b).
   - `features/orders` holds the list and the point of sale, with one `orderKeys`: a list's key is its API query. The panel's header component is now `order-info-section.tsx`, since the point of sale already had an `order-header-section.tsx`.
   - `records.py` keeps the bridges over main's `service.update_order`, `service.delete_order` and `drafts.lookup_plates`.
   - `cash_summary.html` and `tests/web/test_cash_summary.py` stay deleted. The login and permission tests keep both sides.
2. *Buscar por archivo* (c36f685): `pdf_results=None` on the empty form and both upload errors, with four tests, one of them that the message still shows for a read file with no plates.
3. Links (6d20930): the missing-price notice, the timeline and *Inicio* (service, tests, story fixture). In the merge commit, the point of sale's "Ver pedido" and duplicate links too.
4. Checks rerun, Playwright included: see Validation for the one failure.
- #257 was not on `main` when this was pushed, so it may still conflict in `nav.ts`, `shell-nav.test.ts` and the docs, whichever merges second.
