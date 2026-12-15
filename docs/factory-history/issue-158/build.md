STATUS: READY

# Build: Cash summary screen in Next.js, Jinja /cuadre retired

## Summary
- `/cash-summary` is a new Next.js report over `/api/cash-summary`. It has presets in the URL (`from`/`to`, blank means today), KPI cards in COP with the "No incluye placas anuladas" tooltip, the missing-price notice with a "Ver pedidos" popover, per-day tables and *Descargar PDF* through the API client.
- The shell nav and the "Cuadre de hoy" palette action point at `/cash-summary` (`legacy: false`). The Flask nav and `landing_url()` do the same.
- nginx `cash-summary.conf` routes `/cash-summary` to Next and 301s `/cuadre` and `/cuadre/pdf`, keeping the range.
- The Jinja template, `routes.py`, the blueprint and their tests are deleted. The API, service, schemas, `openapi.json` and the generated client are unchanged. Draft PR: https://github.com/nickkmm/plates/pull/252
- Round 2 (UI review): the day tables fit a 375 px phone with no inner scroll (Cantidad hidden below `sm`), and the KPI strip puts Total on its own row with the method cards stretching across one row, so no row is left half empty.

## Design plan (frontend-design)
- **References used** (from the spec): KPI Card (quiet label over one figure), Admin Dashboard Cards (range on top, then KPIs, then detail), Range Calendar With Presets (named presets beside the calendar), Payment Summary Card (right-aligned money and subtotal row), shadcn Alert (one-line warning with an inline action).
- **Colour (tokens only):** `background`/`card` surfaces with `border` hairlines (60). `foreground`/`muted-foreground` text (30). `primary` (brand yellow) used once, as the Total card's 4px left rule (10). `warning`/`warning-tint` only for the missing-price notice. The pressed preset is the ink `default` button.
- **Type:** the system stack. h1 at 2xl/600. Card labels sm muted. Total figure 3xl/600 tabular-nums, method figures xl/600. Table sm with tabular numbers.
- **Layout (left aligned, one column):**
```
Cuadre de caja                                   [Descargar PDF]
[Hoy] [Ayer] [Esta semana] [Este mes]   [cal 01/12 - 14/12]
! 3 placas sin precio no están en el total.        [Ver pedidos]
|Total (i)          | CRÉDITO   | EFECTIVO
|$ 12.845.000       | $ 3.200.000 | $ 4.815.000
 OTROS | SIN FORMA DE PAGO | TRANSFERENCIA
13/12/2026
[Forma de pago | Placas | Cantidad | Total] ... Subtotal
```
- **The one memorable element:** the wide Total card with the yellow road-sign rule. Everything else stays quiet.
- **Review against generic tells:** no gradient or shadow card kit (flat cards with hairline borders, as on /inventory), no all-caps eyebrows (the stored values are capitals only because they are data), no middle-dot meta strings, no arrows on buttons. Revised during the build: the first grid (7 columns at xl) broke amounts mid-number at 1280 px. It is now 2/3/4 columns with `whitespace-nowrap` figures, and the day tables have fixed column widths so they line up across days.

## Changes
- `frontend/src/features/cash-summary/`:
  - `schemas.ts`: generated types, `RANGE_PRESETS`, `effectiveRange`, `activePreset`, `missingPriceText` (real singular) and `pdfFileName`.
  - `api/`: `cashSummaryKeys`, `useCashSummary` (keepPreviousData, `retryUnlessClientError`) and `useDownloadCashSummaryPdf` (blob through `api`, `<a download>` plus revoke, `toastError` on failure).
  - `components/` (round 2: `day-table.tsx` drops the 30rem minimum and hides Cantidad below `sm`; `kpi-strip.tsx`, `kpi-card.tsx` and `cash-summary-skeleton.tsx` put Total on its own row and the method cards in one flex-wrap row): `CashSummaryScreen` (permission gate), `CashSummaryView` (nuqs `from`/`to`, header, controls, 400 banner, 403 state), `CashSummaryContent` (skeleton, error with Reintentar, report), `CashSummaryReport`, `RangeControls` (44px presets with `aria-pressed` and `DateRangePicker` "Fechas del cuadre"), `KpiStrip`, `KpiCard` (info tooltip), `MissingPriceNotice` (popover of `/records/<id>` links), `DayTable`, `DownloadPdfButton`, `CashSummarySkeleton`, `CashSummaryNoPermission`, and stories for the strip, notice, day table and range controls, each with a Dark variant.
  - `index.ts`.
- `frontend/src/app/(app)/cash-summary/{page,loading,error}.tsx`: thin route, as in `customers/`.
- `frontend/test/cash-summary.test.tsx` (12 tests) and `frontend/e2e/cash-summary.spec.ts` (9 tests).
- Shell: `nav.ts` (entry and `LANDING_ORDER`), `command-palette.tsx`, `command-palette-view.stories.tsx` and `test/shell-nav.test.ts`.
- nginx: `deploy/nginx/routes/cash-summary.conf` (the three locations), its README bullet, and `tests/test_nginx_conf.py::test_cash_summary_is_routed_to_next_and_the_old_urls_redirect_with_the_range`.
- Flask:
  - Deleted `app/web/templates/cash_summary.html`, `app/cash_summary/routes.py` and `tests/web/test_cash_summary.py`.
  - `app/web/app.py`: import, registration and docstring.
  - `app/web/navigation.py`: `("/cash-summary", "Cuadre", "cash_summary.view", ())`.
  - Docstrings of `app/cash_summary/__init__.py` and the `api.py` module.
- Tests:
  - `tests/web/test_permissions.py`: `/cuadre` uses replaced by `/api/cash-summary`, `/records` or `/declaraciones`, and a new `TestCashSummaryScreenIsNext` (landing, admin nav link, 404s).
  - `tests/web/test_login.py`: the production nav check now looks for `/cash-summary`.
  - `tests/api/test_cash_summary_api.py`: the Jinja file-name test is removed.
- Docs: `docs/FRONTEND.md` (new "Cash summary (`/cash-summary`)" section), `docs/WEB.md`, `README.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/DOMAINS.md` and `CLAUDE.md`.
- Merged `origin/main` (#249, orders API) cleanly, so the branch is current.

## Acceptance criteria
1. [x] `PORT=5650 npx playwright test e2e/cash-summary.spec.ts`: 9 passed. "Ayer writes yesterday into the URL and changes the totals" checks `from=<yesterday>&to=<yesterday>` and the Total going from $ 130.000 to $ 75.000, also after a reload. "Descargar PDF downloads the range's file" checks `suggestedFilename() === cuadre_<today>_<today>.pdf`, and the stub serves `%PDF` bytes.
2. [x] Same run: "one plate without price shows the singular notice" sees "1 placa sin precio no está en el total". The axe scans in light and dark report `[]`.
3. [x] `npx vitest --run test/cash-summary.test.tsx`: 12 passed. It covers singular and plural notices, no notice at 0, popover links `/records/7` and `/records/9`, KPI cards in COP, Ayer's request, the 400 banner with no table or PDF button, the empty-range line and its focus action, no permission, and the PDF request and file name, plus the PDF error toast.
4. [x] Both files are deleted. `grep -rn "cash_summary.cuadre\|cash_summary.html\|cash_summary.routes" app tests` prints nothing.
5. [x] `TestCashSummaryScreenIsNext` in `tests/web/test_permissions.py`: `/cuadre` and `/cuadre/pdf` answer 404, the admin's `/records` nav has `href="/cash-summary"`, and `landing_url` returns `/cash-summary`. Note: the seeded `point_of_sale` role also has `orders.capture`, and `/ingest` comes first in `NAV_ITEMS`. A real point_of_sale user therefore lands on `/ingest`, unchanged from before. The test asserts `/cash-summary` for a `cash_summary.view`-only user and for the point_of_sale codes without `orders.capture`.
6. [x] `deploy/nginx/routes/cash-summary.conf` has exactly the three locations, and the new nginx test asserts each path and body (gate quick: passed).
7. [x] `nav.ts` has `{ id: "cash-summary", ..., href: "/cash-summary", ..., legacy: false }`, and the palette has `href: "/cash-summary", legacy: false`. `grep -rn '"/cuadre"' frontend/src frontend/test frontend/e2e` prints nothing.
8. [x] Checked on `next dev` (port 5650) with the API stubbed in Playwright. `agent-browser` is not installed here, and `next dev` has no `/api` proxy without the nginx stack.
   - *Hoy* is `aria-pressed=true` with no params.
   - The Total info button shows the tooltip "No incluye placas anuladas" on hover and on keyboard focus (e2e test).
   - `?from=2026-12-10&to=2026-12-01` shows the API's message in one `role=alert` banner with no table and no PDF button, and *Hoy* recovers (e2e test).
   - At 375 px `scrollWidth` equals `clientWidth` (e2e test and screenshots: 375/375, 1280/1280).
   - Round 2: the 375 px e2e test also checks that the day table's Total header is fully in the viewport, that the table frame has no inner scroll, and that axe reports no violations (this was `scrollable-region-focusable` before). Screenshots with all five methods: `r2-375.png` and `r2-1280.png` in the scratchpad. At 1280 px Total fills row one and the five method cards fill row two. At 375 px the cards sit two per row and the last one stretches full width. The table shows Forma de pago, Placas and Total.
9. [x] `git diff --stat origin/main -- app/cash_summary/service.py app/cash_summary/schemas.py openapi.json frontend/src/lib/api/schema.d.ts` prints nothing (after merging `origin/main`). As a result, the `service.py` docstring that requirement 26 asks to update was left as is: AC 9 forbids any change to that file. Its line 3 still says "The real orchestration logic behind `/cuadre`", which reads as history.
10. [x] Stories exist for KpiStrip (OneMethod, FiveMethods, ZeroTotal), MissingPriceNotice (OnePlate, ManyPlatesAndOrders), DayTable (OneRow, ManyRows, LongValues) and RangeControls (Today, Yesterday, ThisWeek, ThisMonth, CustomRange), each with a Dark variant. `npm run build-storybook` passed. `storybook:a11y` with `-g "CashSummary|DateRangePicker|CommandPalette"` gave 72 passed (light and dark). The full run is left to the Stop hook's checks.
11. [x] The docs no longer describe `/cuadre` as a live Flask screen. The remaining mentions are the 301 redirects and history: `docs/DATABASE.md` "Phase 5b" index note, the FRONTEND.md copy table, and the `api.py` "the old Jinja /cuadre". `docs/FRONTEND.md` has "### Cash summary (`/cash-summary`)".
12. [x] The PR #252 description has the 6-point review checklist with how each was verified, the parity table (the dropped plate-type column included) and the improvements list.

## Validation
- Round 2: `npm run typecheck` passed. `npx eslint src/features/cash-summary e2e/cash-summary.spec.ts` passed. `npx vitest --run test/cash-summary.test.tsx` passed (12). `PORT=5650 npx playwright test e2e/cash-summary.spec.ts` passed (9).
- `factory/bin/gate 055 --quick tests/web/test_permissions.py tests/web/test_login.py tests/api/test_cash_summary_api.py tests/test_nginx_conf.py tests/core/test_cash_summary.py tests/web/test_records.py`: PASS (163 passed, ruff and mypy clean).
- After the merge, `gate --quick tests/web/test_permissions.py tests/web/test_login.py tests/test_nginx_conf.py tests/api/test_openapi.py`: PASS (65 passed).
- `npm run typecheck`, `npx eslint` on the changed paths and `npm run gen:api:check`: pass (also after the merge).
- `npx vitest --run test/cash-summary.test.tsx test/shell-nav.test.ts test/shell.test.tsx`: pass.
- `npm run build`: pass (`/cash-summary` prerendered).
- `npx playwright test e2e/cash-summary.spec.ts e2e/shell.spec.ts`: pass.
- `npm run build-storybook` and the filtered `storybook:a11y`: pass.

## UX audit
```text
# UX audit
Scope: /cash-summary (frontend/src/features/cash-summary, src/app/(app)/cash-summary), shell nav and palette entries
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 banned anti-aesthetics: pass (flat cards, hairline borders, no glass or gradients; one yellow accent)
2 modal vs slide-over: pass (read-only report; only a popover for the order links)
3 single-field rename: n/a (no editing)
4 destructive confirmation: n/a (no destructive actions)
5 copy verb-first, no blame: pass (Descargar PDF, Ver pedidos, Cambiar fechas, Reintentar; 400 copy is the API's)
6 validation on blur: n/a (no form fields; the range is picked, not typed)
7 motion: pass (only the shared Radix popover/tooltip fade and zoom; no new motion)
8 page pattern: pass (9, Analytics / Reporting, report runner: header + parameters + results on one page)
9 overflow/targets: pass (375: scrollWidth 375 = clientWidth; presets and picker h-11; info button 20px glyph with a 44px ::after hit area; round 2: tables fit with no inner scroll, Cantidad hidden below sm)
10 visual finish: pass (screenshots: tables in an L1 card frame, the Total figure is the primary size, no unlabeled controls)

## Visual
Screenshots: scratchpad/shots/cash-375-light.png, cash-375-dark.png, cash-1280-light.png, cash-1280-dark.png
60-30-10: background and cards about 60, ink text and borders about 30, yellow Total rule plus the warning notice about 10
Glyph / paint issues: the 1280 KPI amounts wrapped mid-number in the first pass (fixed)

## Domain skills
anti-slop | pass | no decorative chrome
colour-palette | pass | tokens only, elevation by border
typography | pass | 2xl h1, 3xl/xl figures, tabular-nums
spacing | pass | 4/8 rhythm (gap-2/3/6, p-4)
viewports | pass | 375 and 1280 proven
page-patterns | pass | report runner
forms | n/a | no form
keyboard | pass | presets and info button can take focus; popover traps and returns focus (Radix); empty action moves focus to the presets
surfaces | pass | popover for a short list, no modal
defaults | pass | Hoy is the default range with no params
icon-buttons | pass | the info button has an accessible name and a tooltip
loaders | pass | skeleton matching the cards and table; inline spinner on Descargar PDF
empty-states | pass | one line plus Cambiar fechas inside the detail frame (FRONTEND.md rule 7 wins over the 3-part template)
errors | pass | 400 banner with the API message; others show the message and Reintentar; PDF failure is a toast
verbs | pass | verb + object labels
labels | pass | picker labeled "Fechas del cuadre"; preset group labeled "Rango del cuadre"
motion / transitions / reduced-motion | pass | no new animation; the shared primitives honor reduced motion

## Fixes applied
KPI grid changed from 7 columns at xl to 2/3/4 columns with nowrap figures; day tables use fixed column widths.
Round 2: Total on its own row, the method cards in one flex-wrap row (min 10rem each) so no row is half empty; day tables drop the 30rem minimum and hide Cantidad below sm (axe scrollable-region-focusable fixed).

## Unproven
None for the working set. The visual rows were scored from the screenshots.
```

## Log
### Round 1
- Built the Next screen, hooks, stories, Vitest and Playwright specs. Flipped the shell nav and palette, added the nginx route and test, retired the Jinja page and its tests, and updated the docs and CLAUDE.md.
- Spec discrepancies:
  - AC 5's "point_of_sale user lands on /cash-summary" does not hold for the seeded role, which has `orders.capture`. The test uses `cash_summary.view` users without it.
  - Requirement 26 asks to edit the `service.py` docstring, but AC 9 forbids any change to that file. AC 9 wins, and the file is unchanged.
- AC 8 was verified on `next dev` with a stubbed API through Playwright, because `agent-browser` is not installed.
- Merged `origin/main` (orders API, #249) without conflicts. Opened draft PR #252.

### Round 2
- Gate: passed in round 1. Code and UX reviews: PASS, so no change was needed. Their notes were left as they are: the `service.py` docstring is AC 9's conflict, and the placeholder-data dimming and the PDF button style are optional.
- UI review finding 1 (day table at 375 px): removed `min-w-[30rem]`. Cantidad is hidden below `sm`, Total takes 2/5 of the width there, and the subtotal row keeps its column alignment. No scroll region remains, so `scrollable-region-focusable` no longer applies. The 375 px e2e test now checks the Total header is in view, that the frame has no inner scroll, and that axe is clean.
- UI review finding 2 (half-empty KPI row at 1280 px): instead of a six-column grid, Total gets its own full-width row and the method cards share one flex-wrap row (`min-w-40 flex-1`). Every row fills its width with 1 to 5 methods at any width. Checked with five methods, SIN FORMA DE PAGO included. The skeleton and the FRONTEND.md section were updated to match.
- Commit `2ed3088`, pushed.
