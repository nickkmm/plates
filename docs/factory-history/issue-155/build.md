STATUS: READY

# Build: Move "Buscar por archivo" into the /orders screen

## Summary
- On `/orders`, *Buscar por archivo* now opens a side panel (`?lookup=1`) with the shared `FileDropzone`. The panel posts the file to `POST /api/plate-lookups` and shows each plate with its orders and their production badges.
- Clicking an order in the result opens the order panel in place of the lookup. Closing the order panel brings the lookup back with the same result.
- The Flask bridge is deleted: `app/orders/routes/`, `records_search_pdf.html`, the nav endpoints and its web tests. No Flask route remains under `/records`. nginx and `next dev` answer `/records/search-pdf` with a 301 to `/orders?lookup=1`.
- The lookup behaviours from the old tests moved to the API tests. The web tests that used the page now use `/`, `/api/orders` or `NAV_ITEMS`. The docs are updated, and draft PR #273 is open.
- Rounds 2 and 3: each order is a short column ("Pedido <n.º>" kept on one line, then the date, then the customer), so nothing wraps around a "·" at 375 px, and the badge cell has right padding.

## Design plan (frontend-design)
- **Pattern:** list (`/orders` stays the list page). The lookup is a slide-over (`SidePanel`), one sheet at a time with the order panel.
- **Colour:** existing tokens only. `card`/`background` surfaces, `border` hairlines on the result frame, `muted-foreground` for meta text, `info` for the order links (as in the list's N.º de pedido), and `StatusBadge` tones for production. No new colour.
- **Type:** the app's sans at `text-sm`. `font-semibold` only on the order link. Plates use the mono `<Plate>`.
- **Wireframe:**
```
| Buscar por archivo                          [x] |
| Sube un pedido para ver si sus placas ... (1 line)|
| +- - - - - - - - - - - - - - - - - - - - - - -+ |
| |  ^  Arrastra el pedido aquí o elige el archivo| |
| |     PDF o Excel · 12 MB máximo              | |
| +- - - - - - - - - - - - - - - - - - - - - - -+ |
| (o) Buscando las placas      <- while reading     |
| Se revisaron 3 placas de pedido-4130.pdf.         |
| +-------+-------------------------+-------------+ |
| |Placa  |Pedidos                  |Producción   | |
| |ABC123 |Pedido 4127 · 01/12 · X  |(Entregada)  | |
| |       |Pedido 4128 · 02/12 · Y  |(Lista ...)  | |
| |HMF922 |Sin pedido               |             | |
| +-------+-------------------------+-------------+ |
```
- **Alignment:** everything is left-aligned. Each plate is one row group (`<th scope="rowgroup" rowSpan>`) with one row per order, so each badge sits on its order's line even when a long customer name wraps.
- **Memorable element:** the plate drawn like the real plate, next to the orders that already hold it. Everything else stays quiet.
- **Review against generic tells:** no cards, no gradients, no eyebrows and no arrows. The " · " meta joiner is the spec's own copy ("Pedido 4127 · 01/12/2026 · TRANSITOS SAS"), so it was kept.
- **21st.dev references (from the spec):** File Dropzone (amankaushik481) for the plain zone; File Upload 04 (ephraimduncan) for the heading, help line, zone and content order; Upload Queue (aadixc0de) for the one-line file summary; Orders Table (infiniterraetincelle) for compact rows with a linked order and a status pill; Sheet (sopo) for the right-hand sheet that `SidePanel` already implements.

## Changes
- `frontend/src/features/orders/url-state.ts`: adds `lookup`, a flag parser that reads `1` or `true` and writes `1`. nuqs' `parseAsBoolean` reads only `true`, which would not open the panel from the `?lookup=1` redirect.
- `frontend/src/features/orders/api/use-plate-lookup.ts` (new): a `useMutation` multipart POST to `/api/plate-lookups` that returns `items`. It saves nothing and invalidates nothing.
- `frontend/src/features/orders/components/plate-lookup-panel.tsx` (new, connected): `SidePanel` and the hook. It maps errors (ApiError message, 413 to `FILE_TOO_BIG`, other failures to `UNEXPECTED_MESSAGE` through `asApiError`).
- `plate-lookup-body.tsx`, `plate-lookup-results.tsx` and `plate-lookup-rows.tsx` (new, presentational): the help line, the zone, the "Buscando las placas" status, the summary, the table, the empty state and the order buttons. Since round 3, each order is a column: the "Pedido <n.º>" button (`whitespace-nowrap`), then the date, then the customer, each on its own line with no joiner. The badge cell has `pr-4`. `plate-lookup-body.stories.tsx` (new) has 9 stories.
- `orders-view.tsx`: the header `Button` sets `lookup`, and the eslint-disable and `<a>` are gone. The panel stays mounted once opened (`lookupShown`) and is open while `lookup && order === null`. The file is 111 lines.
- `schemas.ts`: adds the `PlateLookup` and `PlateLookupOrder` types and `plateLookupSummary`. `hooks/use-prefill.ts` exports `asApiError` and `PEDIDO_ACCEPT`, and `load-order-section.tsx` now uses `PEDIDO_ACCEPT`.
- `frontend/test/plate-lookup.test.tsx` (new) covers the summary for 0, 1 and 3 plates, order lines against "Sin pedido", the click handler and the empty state. `frontend/test/shell-nav.test.ts` now uses `/records/42` as its legacy example.
- `frontend/e2e/orders.spec.ts`: adds the lookup flow test, the 400 test and axe on the lookup panel in light and dark. `frontend/e2e/login.spec.ts`: the next-path test now lands on `/orders`.
- `frontend/next.config.ts` and `deploy/nginx/routes/orders.conf`: the `/records/search-pdf` 301 to `/orders?lookup=1`. `tests/test_nginx_conf.py` asserts it.
- Deleted `app/orders/routes/`, `app/web/templates/records_search_pdf.html` and `tests/web/test_records_search_pdf.py`. `app/web/app.py` loses the import, the registration and the docstring line. `app/web/navigation.py` changes Pedidos' active endpoints to `()`. Updated comments and docstrings in `_nav.html`, `app/orders/__init__.py`, `drafts.py`, `drafts_api.py`, `service.py`, `tests/conftest.py` and `tests/core/db/test_orders.py`.
- `tests/api/test_plate_lookups_api.py`: adds tests for saves nothing (PDF and xlsx, with an existing plate and `process_rows` patched to fail), text, empty, not-a-pedido and no-lines files returning 400 `invalid_file`, the production role allowed, and a 4 MB pedido not refused.
- `tests/web/test_records.py`: GET and POST `/records/search-pdf` return 404, and `url_map` has no `/records` rule.
- `tests/web/_helpers.py`: adds `log_in_without_permissions` (renders `_nav.html` via `/`'s 403 page) and `nav_links` (`NAV_ITEMS` filtered by `/api/auth/me`'s permissions). Retargeted tests in `test_login.py`, `test_permissions.py` (plus a new `landing_url({"records.view"}) == "/orders"` test), `test_roles.py`, `test_token_flow.py`, `test_csrf.py` (`TestUpload` deleted), `test_nav_logout.py` and `conftest.py`, plus `tests/api/test_auth_api.py` and `test_users_api.py`.
- Docs: `CLAUDE.md`, `README.md`, `docs/WEB.md`, `docs/FRONTEND.md` (URL state, the new **Buscar por archivo** bullet, Redirects, Follow-ups and the copy table row), `docs/ARCHITECTURE.md`, `docs/DOMAINS.md`, `docs/DATABASE.md` (stale template reference), `docs/LOCAL_DEVELOPMENT.md`, `docs/MIGRATION_PLAN.md` and `deploy/nginx/routes/README.md`.

## Acceptance criteria
1. [x] Clicking *Buscar por archivo* opens the "Buscar por archivo" dialog without a page load, and the URL becomes `/orders?lookup=1`. Evidence: e2e "Buscar por archivo looks up a pedido's plates…", which passes.
2. [x] Dropping `pedido-4130.pdf` sends multipart `file` (the test checks the content-type boundary and `name="file"; filename="pedido-4130.pdf"`). The panel shows "Se revisaron 2 placas de pedido-4130.pdf.", a row with the "Pedido 4127" button, "01/12/2026", "TRANSITOS SAS" and "Entregada", and a row with "Sin pedido". Evidence: `npx playwright test e2e/orders.spec.ts`, 18 passed.
3. [x] Clicking "Pedido 4127" opens the "Pedido 4127" dialog with `order=42` and hides the lookup. Escape brings the lookup back with the same summary and the URL `/orders?lookup=1`. Evidence: same test.
4. [x] A 400 `invalid_file` shows "No pudimos leer el archivo. Sube un PDF o un Excel (.xlsx)." as the zone's alert. Evidence: e2e "Buscar por archivo shows the API's message…".
5. [x] Axe shows no violations on the lookup panel with results, in light and dark. Evidence: e2e passes.
6. [x] The `PlateLookupBody` stories cover empty, reading, error, zero plates, one without an order, one in one order, several orders, 24 plates and a long customer name. `npm run build-storybook` then `storybook:a11y` (filtered to the new stories): 18 passed in light and dark.
7. [x] Vitest `test/plate-lookup.test.tsx` covers 0, 1 and 3 plates. `npm run test -- --run`: 59 files, 664 tests passed.
8. [x] `tests/web/test_records.py::test_no_flask_route_is_left_under_records` asserts `[]`, and `test_the_search_by_file_is_gone` asserts 404 for GET and POST. Both pass.
9. [x] `app/orders/routes/`, `records_search_pdf.html` and `tests/web/test_records_search_pdf.py` are deleted (`git rm`).
10. [x] `git grep` matches only the nginx and next.config redirect, `tests/test_nginx_conf.py`, `tests/web/test_records.py`, and doc lines describing the redirect (CLAUDE.md, README.md, docs/WEB.md, docs/FRONTEND.md, deploy/nginx/routes/README.md) or the MIGRATION_PLAN mapping and history. One exception: `ARCHITECTURE_AND_POS_PLAN.md` (633, 745, 909). That root-level document is a historical plan recording past state ("it was verified that it would break today"), so I left it as written.
11. [x] `tests/api/test_plate_lookups_api.py` has `test_saves_nothing_even_when_a_plate_already_exists` (pdf and xlsx), `test_a_file_that_is_not_a_pedido_answers_invalid_file` (text, empty, not-a-pedido, no-lines), `test_the_production_role_may_look_up` and `test_a_multi_megabyte_pedido_is_not_refused_for_its_size`. All pass, and `test_zero_one_and_several_orders` already covers xlsx.
12. [x] `tests/web/test_permissions.py::TestCashSummaryScreenIsNext::test_landing_url_of_a_records_only_user_is_the_orders_list` passes.
13. [x] `tests/test_nginx_conf.py` asserts `location = /records/search-pdf` with `return 301 /orders?lookup=1;` and that the `(\d+)` regex does not match `/records/search-pdf`. `next.config.ts` has the same redirect.
14. [x] `frontend/e2e/login.spec.ts` now has "signing in from /login?next=/orders lands on Pedidos" (URL `/orders`, heading "Pedidos"). It needs the compose stack, so it did not run here.
15. [x] `git diff origin/main --stat -- openapi.json frontend/src/lib/api/schema.d.ts` is empty.
16. [x] The listed docs no longer describe a live Flask page, and `docs/FRONTEND.md` "Orders" has the **Buscar por archivo** bullet.
17. [x] PR #273's description has the Review checklist (6 points), the parity list and the improvements with reasons, including the deleted and moved tests.

## Validation
- `factory/bin/gate 075-move-buscar-por-archivo --quick tests/web tests/api/test_plate_lookups_api.py tests/api/test_auth_api.py tests/api/test_users_api.py tests/api/test_order_drafts_api.py tests/test_nginx_conf.py tests/core/db/test_orders.py -n auto`: ruff and mypy pass, 491 tests pass.
- `ruff check` on the changed test files: passes.
- `npm run lint`, `npm run typecheck`, `npm run test -- --run` (664) and `npm run build`: all pass.
- `PORT=5850 npx playwright test e2e/orders.spec.ts`: 18 pass. On the first run, the existing "delete confirmation … in light" axe test failed once: a contrast read caught mid-animation on the destructive button, which this change does not touch. It passed 4 of 4 on a rerun with `--repeat-each 2`, and the full spec passed on the final run.
- `npm run build-storybook` and `storybook:a11y` for PlateLookupBody: 18 pass.

## UX audit
```
# UX audit
Scope: /orders header button and the Buscar por archivo panel (plate-lookup-*.tsx, orders-view.tsx, url-state.ts)
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no banned aesthetics. Tokens only, no gradients, glass or cards.
2 pass: a slide-over (SidePanel) for a multi-step consult over the list, not a modal.
3 n/a: no rename.
4 n/a: nothing destructive (consult only).
5 pass: verb-first copy ("Arrastra el pedido…", "Sube un pedido…", "Sube otro pedido"). Errors are the API's tú messages with a fix, no blame.
6 n/a: no form fields. The zone validates type and size on drop.
7 pass: the only motion is the spinner (animate-spin with motion-reduce:animate-none) and the SidePanel's existing transition.
8 pass: the list pattern with a slide-over. No new page.
9 pass: scrollWidth is 375 at 375 px. Order buttons have a 44 px hit area (after:-inset-y-3, rows ≥ 44 px, measured 64 px with wrapped meta) and the header Button is h-11.
10 pass: from the screenshots, the result table has a bordered L1 frame with a header row and hairlines between plates, primary text at text-sm, and order links in info colour with a semibold weight.

## Visual
Screenshots (scratchpad): result-375-light/dark, result-1280-light/dark, empty-375/1280-light/dark, list-375/1280-light/dark
60-30-10: about 70% background/card, 25% muted text and hairlines, 5% accents (info links and status tints).
Glyph/paint issues: none.

## Domain skills
anti-slop | pass | no decoration beyond the spec
colour-palette | pass | tokens only, border then card elevation
typography | pass | one size (text-sm), semibold on the link only
spacing | pass | 4/8 rhythm (gap-4 body, gap-3 result, py-3/px-2 cells)
viewports | pass | 375 without overflow; the table scrolls inside its frame if ever needed; 44 px targets
page-patterns | pass | list plus slide-over
surfaces | pass | slide-over, one sheet at a time with the order panel
forms | n/a | no fields
labels | pass | the zone button has a visible label and a hint; the table has an aria-label
verbs | pass | no OK/Submit; verb-first help and empty copy
errors | pass | the API message under the zone (role=alert); network and unexpected messages from lib/api/errors
keyboard | pass | real buttons with focus rings; SidePanel traps and restores focus; Escape closes (e2e)
loaders | pass | inline spinner status line while the request runs, zone disabled
empty-states | pass | "El archivo no tiene placas para revisar. Sube otro pedido." (one line and the next action)
motion / transitions / reduced-motion | pass | the spinner honours reduced motion; no new animation
defaults | n/a | nothing to default
icon-buttons | n/a | no icon-only buttons added (the close button is SidePanel's own)
typography / spacing heuristics | notes only: none

## Fixes applied
- Order buttons had a 36 px hit area. Cells now use py-3 and the button uses after:-inset-y-3, for 44 px without overlap.

## Unproven
- none
```

## Log
### Round 1
- Built the panel, hook, presentational components, stories, vitest and e2e tests as the spec describes. Deleted the Flask bridge, moved its lookup tests to the API tests and retargeted the other web tests.
- Deviation: the spec names `parseAsBoolean`, but nuqs' `parseAsBoolean` reads only `"true"`, so the required `?lookup=1` would not open the panel. I used a small flag parser (`1` or `true` reads as on, written `1`) in `url-state.ts`.
- Kept the 413 mapping to the 12 MB message, as the point of sale does. Spec requirement 9 does not list 413, but without the mapping the user would get the raw 413 message.
- Left `ARCHITECTURE_AND_POS_PLAN.md` unchanged as a historical record (see AC 10).
- The UX audit found order buttons under 44 px and I fixed them.
- `next dev` rewrites `frontend/AGENTS.md` on every run. I reverted that each time and did not commit it.

### Round 2
- Gate: PASS (checks.sh on d2cf87c). review-code: PASS, no findings. review-ux: PASS, no findings.
- review-ui finding 1 (at 375 px the order meta wraps into fragments, with lines starting with "·", and the "Lista para entregar" badge touches the right border): in `plate-lookup-rows.tsx`, each order is now a flex column. The "Pedido <n.º>" button is on the first line and "<fecha> · <cliente>" on the line under it, so the separator sits only between the two values, and no line starts with "·" in the 375 px screenshots (light and dark). The production cell has `pr-3`, so the badge clears the border. The vitest and e2e assertions now check the button and the meta line separately, and FRONTEND.md describes the two lines.
- review-ui note (dark mode not checked): I took fresh 375 and 1280 px screenshots of the real `/orders?lookup=1` panel in light and dark (scratchpad `r2-*.png`). The rows and badges read well, and scrollWidth equals the viewport width. `storybook:a11y` runs every story in light and dark (18 pass), and the e2e axe test on the panel with results passes in both modes.
- review-ui note ("verificar" vs "revisar"): I kept "revisar". Spec requirement 7 names "El archivo no tiene placas para revisar. Sube otro pedido.", and it matches "Se revisaron N placas". The PR parity list now gives this reason.
- review-ui note (the lookup → order → back transition not exercised): the e2e test "Buscar por archivo looks up a pedido's plates, and an order opened from it comes back to the result" drives it in a browser and passes.
- Validation: eslint and typecheck pass, vitest `plate-lookup.test.tsx` 3 pass, `e2e/orders.spec.ts` 18 pass, and `storybook:a11y` on PlateLookupBody 18 pass. Pushed c29e121, and the PR body is updated.

### Round 3
- Gate: PASS (checks.sh on c29e121). review-code: PASS. review-ux: PASS.
- review-ui finding 1 ("Pedido / 4127" wraps at 375 px): the order button has `whitespace-nowrap` in `plate-lookup-rows.tsx`. In the 375 px screenshot, "Pedido 4127" stays on one line.
- review-ui finding 2 (the date line ends with "·" when the customer wraps): the joiner is gone. The date and the customer are each on their own line (the date with `tabular-nums`), so no line starts or ends with a separator. The vitest and e2e assertions, FRONTEND.md and the PR parity line are updated to match.
- review-ui note (the badge sits about 5 px from the border): the status cell's padding went from `pr-3` to `pr-4`.
- review-ui note (dark mode and the /orders panel not checked): I took fresh screenshots of the real `/orders?lookup=1` panel at 375 and 1280 px in light and dark (scratchpad `r3-*.png`), and scrollWidth equals the viewport width. `storybook:a11y` runs every story in light and dark, and the e2e test drives the lookup → order → back flow with axe on the panel in both modes.
- Validation: eslint and typecheck pass, vitest `plate-lookup.test.tsx` 3 pass, `e2e/orders.spec.ts` 18 pass, and `storybook:a11y` on PlateLookupBody 18 pass. Pushed 88f6aa8, and the PR body is updated.
