# Cash summary screen in Next.js, Jinja /cuadre retired

> Issue #158: Build the cash summary screen in Next and retire /cuadre

## Summary
- `/cash-summary` becomes a Next.js report (pattern 9, Analytics / Reporting, report-runner subtype). It has range presets in the URL, KPI cards in COP, the missing-price notice, a per-day detail table and *Descargar PDF*, all read from the existing `/api/cash-summary` API.
- Per intake, "Ver pedidos" opens a list of the affected orders, each linking to `/records/<id>`, because there is no filtered `/orders` screen yet.
- nginx sends `/cash-summary` to Next. `/cuadre` and `/cuadre/pdf` answer 301, keeping the range. Both navs and the "Cuadre de hoy" palette action point at `/cash-summary`.
- `cash_summary.html`, `app/cash_summary/routes.py`, their blueprint registration and `tests/web/test_cash_summary.py` are deleted. The API, `service.py` and the PDF layout do not change.

## Context

**API (unchanged, `app/cash_summary/api.py`, models in `app/cash_summary/schemas.py`, rules in `service.py`):**
- `GET /api/cash-summary?from=&to=` (YYYY-MM-DD). A blank or missing date is today in Bogotá. It needs `cash_summary.view`.
  - **200** `CashSummaryOut`: `from`, `to`, `total` (whole pesos), `totals_by_payment_method[{payment_method, total}]` (only the methods present in the range, sorted by name, `SIN FORMA DE PAGO` included), `days[{order_date, subtotal, rows[{payment_method, plate_count, quantity, total}]}]` and `missing_price{plate_count, orders[{id, order_number}]}`.
  - **400** `invalid_filter` with a Spanish message (bad date, or `from` after `to`).
  - **401** / **403**.
- `GET /api/cash-summary/pdf?from=&to=` takes the same params and returns the PDF attachment `cuadre_<from>_<to>.pdf` (or the same 400).
- The API's missing-price list gives order id and number only, not the plate type that today's page shows (see Assumptions).
- The typed client already has both paths (`frontend/src/lib/api/schema.d.ts`). `frontend/src/lib/api/client.ts` (`api`) refreshes the session on a 401 and sends `X-Requested-With`.

**Today's Jinja page (to retire):**
- `app/web/templates/cash_summary.html` has the `desde`/`hasta` form (default today), an intro paragraph, *Descargar PDF* (shown only when there is a summary), the 400 error box, the empty line "No hay órdenes con placas en este rango.", one table per day (Forma de pago, Placas, Cantidad, Total, then a "Subtotal <fecha>" row), "Total del rango", and the "Placas sin precio" table (order number linking to `records.record_detail`, and plate type).
- `app/cash_summary/routes.py` has `GET /cuadre` and `GET /cuadre/pdf`, both `@permission_required("cash_summary.view")`. The blueprint is registered in `app/web/app.py` (import line 93, `register_blueprint` line 195, docstring line 36).
- `app/web/navigation.py` has the `NAV_ITEMS` entry `"cash_summary.cuadre"` (label "Cuadre"), which `_nav.html` and `landing_url()` use.
- Tests that reach `/cuadre`:
  - `tests/web/test_cash_summary.py` (whole file);
  - `tests/web/test_permissions.py` lines 154, 180-190 and 214;
  - `tests/web/test_login.py` line 132;
  - `tests/api/test_cash_summary_api.py` `test_pdf_file_name_matches_the_jinja_route` (line 288).
  - The service rules stay covered by `tests/core/test_cash_summary.py` and `tests/api/test_cash_summary_api.py`.

**Front end (`frontend/`):**
- Patterns to copy:
  - `src/features/customers/` for the feature layout (`api/` key factory and hooks, `components/`, `schemas.ts`, `index.ts`);
  - `customers-screen.tsx` for the permission gate with `StatusMessage` from `@/features/shell`;
  - `customers-view.tsx` for `nuqs` `useQueryStates`;
  - `src/app/(app)/customers/{page,loading,error}.tsx` for a thin route inside `Suspense`;
  - `frontend/e2e/production.spec.ts` for an e2e spec that stubs the API on `next dev` (`signIn`, `page.route`, AxeBuilder in light and dark, `test.skip` when `E2E_BASE_URL` is set).
- Shared pieces:
  - `src/lib/dates.ts` already has `todayInBogota`, `todayRange`, `yesterdayRange`, `thisWeekRange` (Monday to today) and `thisMonthRange`.
  - `src/lib/format.ts` has `formatCurrency` and `formatDate`.
  - `src/components/`: `date-range-picker.tsx` (`DateRangePicker` with `presets`; its story already uses the label "Fechas del cuadre"), `page-header.tsx`, `empty-state.tsx`, `form-banner.tsx`, `skeleton-variants.tsx` and `toast.ts` (`toastError`).
  - `src/components/ui/`: `tooltip.tsx`, `popover.tsx`, `table.tsx` and `button.tsx`.
  - `src/lib/auth`: `usePermission` and `<Can>`.
- The shell:
  - In `src/features/shell/nav.ts`, the `cuadre` entry is `href: "/cuadre", legacy: true`, and `LANDING_ORDER` lists `"cuadre"` second, mirroring `app/web/navigation.py`.
  - In `src/features/shell/components/command-palette.tsx`, the `ACTIONS` entry `today-cash-summary` ("Cuadre de hoy") is `href: "/cuadre", legacy: true`. So is the same entry in `command-palette-view.stories.tsx`.
  - `frontend/test/shell-nav.test.ts` (lines 50, 60, 102) expects `/cuadre`.
- nginx: `deploy/nginx/routes/*.conf` (`production.conf` is the exact-route plus 301 pattern, and `users.conf` shows a 301 to a URL with a query string), `deploy/nginx/routes/README.md`, and `tests/test_nginx_conf.py` (one test per route file, for example `test_production_is_routed_to_next_and_the_old_board_url_redirects`).

**Docs that describe `/cuadre` as the current screen:**
- `docs/FRONTEND.md` ("Cash summary (`/cuadre` today)", line 467; the palette at line 312);
- `docs/WEB.md` (lines 18-20, the route rows 67-68, line 108, lines 472 and 481, the template row 749);
- `README.md` lines 43-44;
- `docs/ARCHITECTURE.md` line 59;
- `docs/DATABASE.md` lines 14 and 258;
- `docs/DOMAINS.md` around lines 767-777;
- `deploy/nginx/routes/README.md`;
- the docstrings of `app/cash_summary/__init__.py`, `app/cash_summary/service.py` (line 3), `app/cash_summary/api.py` (module docstring) and `app/web/app.py`;
- `CLAUDE.md` ("`app/production/`, `app/cash_summary/`: each domain's routes (`routes.py`) ...").

**Design references (21st.dev, structure only; build with the project's tokens):**
1. KPI Card (mhjubayer910): https://21st.dev/@mhjubayer910/components/kpi-card. Reference for a row of quiet KPI cards: label on top, one large figure, no decoration.
2. Admin Dashboard Cards (wrapcoders): https://21st.dev/@wrapcoders/components/admin-dashboard-cards. Reference for the report layout: the range control on top, then the KPI strip, then the detail.
3. Range Calendar With Presets (reui): https://21st.dev/@sean0205/components/c-calendar-16. Reference for named presets (Today, Yesterday, Month to date) next to a custom range calendar.
4. Payment Summary Card (noahgdev): https://21st.dev/@noahgdev/components/dashboardcn-payment-summary-card. Reference for per-payment-method rows with right-aligned money and a subtotal.
5. Alert (shadcn/ui): https://21st.dev/@shadcn/components/alert. Reference for the one-line warning notice with an inline action (the missing-price notice).

## Requirements

**Route and screen**
1. Page pattern: **9, Analytics / Reporting (report runner)**. The layout is:
   - the header ("Cuadre de caja", with *Descargar PDF* as its action, and no intro paragraph);
   - the range controls;
   - the missing-price notice when present;
   - the KPI strip;
   - the detail table.
   Parameters and results stay on the same page.
2. `frontend/src/app/(app)/cash-summary/{page,loading,error}.tsx` are thin, like `customers/`:
   - `page.tsx` sets the title "Cuadre de caja" and renders `CashSummaryScreen` from `@/features/cash-summary` inside `Suspense`.
   - `loading.tsx` is a skeleton of the header, range bar, KPI cards and table.
   - `error.tsx` follows the other routes.
3. `CashSummaryScreen` shows `StatusMessage` ("Sin permiso para esta pantalla", one line, as `customers-screen.tsx` does) without `cash_summary.view`.
4. The screen lives in `src/features/cash-summary/` (`api/`, `components/`, `schemas.ts`, `index.ts`). It follows `docs/FRONTEND.md` "Rules":
   - one component per file, under about 150 lines;
   - a component either fetches through a feature hook or renders props;
   - design tokens only, working in light and dark mode;
   - imports only in the `app → features → components → components/ui` direction.
   A `context/` is added only if state really is shared across depths. Server data stays in TanStack Query and the range stays in `nuqs`.

**Data**
5. Add `cashSummaryKeys` (a query-key factory) and `useCashSummary({from, to})`, which calls `GET /api/cash-summary` through `api` and maps an error to `ApiError` like the other features' hooks. Types come from the generated schema (`components["schemas"]["CashSummaryOut"]`).
6. Add `useDownloadCashSummaryPdf()`:
   - It calls `GET /api/cash-summary/pdf` through `api` with `parseAs: "blob"` and the same `from`/`to` as the screen, so an expired access token is refreshed like any other request.
   - It saves the blob as `cuadre_<from>_<to>.pdf` (an object URL and a temporary `<a download>`, then revoked).
   - A failure shows `toastError` with the API message or a network message.
   - The button is disabled while the download runs.

**Range (URL state)**
7. `nuqs` `useQueryStates` with `from` and `to` (YYYY-MM-DD strings):
   - Absent or blank params mean today (the *Hoy* default), so `/cash-summary` and `/cash-summary?from=&to=` both show today.
   - Choosing a preset writes its explicit `from` and `to`, except *Hoy*, which clears both.
   - A reload or a shared link shows the same range.
8. Range controls (first on the page, always visible): a group of preset buttons *Hoy*, *Ayer*, *Esta semana*, *Este mes* (using the `lib/dates.ts` helpers on `todayInBogota()`), plus `DateRangePicker` for a custom range (label "Fechas del cuadre").
   - The preset matching the current range is shown as pressed (`aria-pressed`).
   - The picker shows the current range.
   - Controls are 44 px tall, as in `docs/FRONTEND.md` "Shared list components".
9. When the API answers 400 (for example `?from=2026-12-10&to=2026-12-01` or a malformed date):
   - one `FormBanner`-style top banner shows the API's message;
   - no KPI cards, notice or table appear, and *Descargar PDF* is hidden or disabled;
   - the range controls stay usable to fix it.
   Any other error (network, 5xx) shows the error message with "Reintentar". A 403 shows the no-permission state.

**KPI cards**
10. The first card is "Total" with `formatCurrency(total)`. Next to its label is an info icon button (accessible name, keyboard focusable) whose `Tooltip` reads "No incluye placas anuladas".
11. Then one card per `totals_by_payment_method` entry, in the API's order. The label is the payment method exactly as stored (`EFECTIVO`, `TRANSFERENCIA`, `CRÉDITO`, `OTROS`, `SIN FORMA DE PAGO`) and the value goes through `formatCurrency`.
    - With no orders, only the Total card shows (`$ 0`).
    - On narrow screens the cards wrap into a grid, and the page never scrolls sideways.

**Missing-price notice**
12. When `missing_price.plate_count > 0`, a warning notice shows above the KPI cards:
    - "<n> placas sin precio no están en el total." with a real singular: "1 placa sin precio no está en el total.";
    - then a "Ver pedidos" button that opens a `Popover` listing each `missing_price.orders` entry as "Pedido <order_number>", a plain `<a href="/records/<id>">` (a full page load to the Flask detail).
    The notice is hidden when the count is 0.

**Detail table**
13. One section per `days` entry, in the API's order:
    - a heading with `formatDate(order_date)`;
    - a table (`components/ui/table.tsx`) with the columns Forma de pago, Placas, Cantidad and Total (numbers right-aligned, Total in COP);
    - a final "Subtotal" row with `formatCurrency(subtotal)`.
    On narrow screens the table scrolls inside its own region.
14. An empty range (`days` empty) shows one line, "Sin pedidos en estas fechas", plus one action that moves the focus to (or opens) the range controls, inside the detail frame. The KPI strip and header stay.

**Copy and states**
15. All copy follows `docs/FRONTEND.md` "Writing the interface (UX copy)":
    - "tú", never voseo;
    - verb plus object on buttons (*Descargar PDF*, *Ver pedidos*);
    - real plurals, no em dashes, no exclamation marks, sentence case;
    - stored values as stored.
    Loading uses skeletons inside the page frame, not a page spinner.

**Shell**
16. `nav.ts`: the entry becomes `{ id: "cash-summary", label: "Cuadre de caja", href: "/cash-summary", permission: "cash_summary.view", icon: CalculatorIcon, legacy: false }`, and `LANDING_ORDER` uses `"cash-summary"` in the same (second) position.
17. `command-palette.tsx` `ACTIONS`: "Cuadre de hoy" becomes `href: "/cash-summary", legacy: false`. Update `command-palette-view.stories.tsx` the same way.
18. Update `frontend/test/shell-nav.test.ts` (and any other test or e2e that expects `/cuadre`) to `/cash-summary`.

**Retire the Jinja page (Flask)**
19. Delete `app/web/templates/cash_summary.html` and `app/cash_summary/routes.py`. Remove the import and `app.register_blueprint(cash_summary_bp)` from `app/web/app.py` and update its docstring. `service.py`, `api.py` (code and route `summary=` strings), `schemas.py` and `openapi.json` are unchanged.
20. `app/web/navigation.py`: the entry becomes `("/cash-summary", "Cuadre", "cash_summary.view", ())`, with a comment like the other Next entries. `landing_url()` for a cash-summary user returns `/cash-summary`.
21. Tests:
    - Delete `tests/web/test_cash_summary.py`.
    - Delete `test_pdf_file_name_matches_the_jinja_route` in `tests/api/test_cash_summary_api.py` (the filename stays asserted by `test_pdf_is_the_cuadre_attachment`).
    - In `tests/web/test_permissions.py` and `tests/web/test_login.py`, replace every `/cuadre` request:
      - permission checks that need the cash summary use `/api/cash-summary` (which answers 200, or 403 JSON);
      - the old-cookie test (line 214) uses another Flask page that still exists;
      - the nav check expects no `href="/cash-summary` for a production user.
    - Add a test that `GET /cuadre` and `GET /cuadre/pdf` answer 404 from Flask.
    - Add one that the admin nav (a Flask page such as `/records`) links `href="/cash-summary"`, and one that `landing_url` for a `point_of_sale` user is `/cash-summary`.

**nginx**
22. Add `deploy/nginx/routes/cash-summary.conf` with a header comment like the others and exactly these three locations:
    - `location = /cash-summary { proxy_pass $front; }`
    - `location = /cuadre { absolute_redirect off; return 301 /cash-summary?from=$arg_desde&to=$arg_hasta; }`
    - `location = /cuadre/pdf { absolute_redirect off; return 301 /api/cash-summary/pdf?from=$arg_desde&to=$arg_hasta; }`
    Add a test to `tests/test_nginx_conf.py` in the style of the production one, asserting the three locations and bodies, and a bullet for the file in `deploy/nginx/routes/README.md`.

**Tests and stories (front end)**
23. Vitest (`frontend/test/cash-summary.test.tsx`, with a mocked API as the other screen tests do):
    - the notice text for 1 plate ("1 placa sin precio no está en el total.") and for 2 plates ("2 placas sin precio no están en el total."), and no notice for 0;
    - the "Ver pedidos" popover links to `/records/<id>`;
    - KPI cards render the total and one card per payment method in COP;
    - choosing *Ayer* requests the API with yesterday's `from`/`to`;
    - a 400 shows the API message in the banner and no table;
    - the empty range shows "Sin pedidos en estas fechas";
    - the PDF hook requests `/api/cash-summary/pdf` with the same range.
24. Storybook stories, in light and dark, for:
    - the KPI strip (one method, five methods, zero total);
    - the missing-price notice (1 plate, many plates and orders);
    - the day table (one row, many rows, long values);
    - the range controls (each preset pressed, custom range).
25. Playwright `frontend/e2e/cash-summary.spec.ts`, stubbing `/api/auth/me` and `/api/cash-summary**` like `production.spec.ts`, where the stub answers by range:
    - choosing *Ayer* puts yesterday's date in `from` and `to` in the URL and the totals change to the stubbed yesterday figures;
    - *Descargar PDF* triggers a download named `cuadre_<from>_<to>.pdf`, and the stub serves `%PDF` bytes;
    - with `missing_price.plate_count: 1` the page shows "1 placa sin precio no está en el total";
    - a user without `cash_summary.view` sees "Sin permiso para esta pantalla";
    - axe scans of `/cash-summary` in light and dark report no violations.

**Docs**
26. Update:
    - `docs/FRONTEND.md`: rename the section to "Cash summary (`/cash-summary`)" and describe the URL state (`from`/`to`, empty means today), the presets, the KPI cards and tooltip, the notice and its popover, the detail table, the PDF download and the empty and error states. The palette text at line 312 is unaffected unless it names `/cuadre`.
    - `docs/WEB.md`: remove the `/cuadre` rows and the `cash_summary.html` row, reword lines 18-20 and 108, and make lines 472/481 not refer to a live `/cuadre`.
    - `README.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md` lines 14 and 258, `docs/DOMAINS.md`, `deploy/nginx/routes/README.md`.
    - The docstrings of `app/cash_summary/__init__.py` (no `routes.py`, no `app.web.helpers` import), `service.py` and the `api.py` module docstring.
    - `CLAUDE.md`: `app/cash_summary/` holds the JSON API, `service.py` and the SQL path, with no HTML routes; its screen is the Next `/cash-summary`.
27. The PR description has:
    - the "Review checklist" (the 6 points of `docs/FRONTEND.md` "Mandatory review", each with how it was verified);
    - a parity list (every field, action, message, permission check and edge case of `cash_summary.html` and `routes.py`, and where it went or why it was dropped, including the plate-type column);
    - the improvements over the issue and docs, each with its reason, or "none".

## Acceptance criteria
1. `cd frontend && npx playwright test e2e/cash-summary.spec.ts` passes. Choosing *Ayer* updates `from`/`to` in the URL and the KPI total, and *Descargar PDF* produces a download named `cuadre_<from>_<to>.pdf`.
2. The same spec: with one plate without price, the page shows "1 placa sin precio no está en el total". The axe scans in light and dark report no violations.
3. `cd frontend && npm run test -- --run test/cash-summary.test.tsx` passes and covers the singular and plural notice, the popover links to `/records/<id>`, the 400 banner and the empty range line.
4. `app/web/templates/cash_summary.html` and `app/cash_summary/routes.py` do not exist. `grep -rn "cash_summary.cuadre\|cash_summary.html\|cash_summary.routes" app tests` finds nothing.
5. A pytest test shows `GET /cuadre` and `GET /cuadre/pdf` answer 404 from Flask. `landing_url` for a `point_of_sale` user is `/cash-summary`, and the admin's Flask nav links `href="/cash-summary"`.
6. `deploy/nginx/routes/cash-summary.conf` holds exactly the three locations of requirement 22, and `tests/test_nginx_conf.py` asserts them.
7. `frontend/src/features/shell/nav.ts` has the entry with `href: "/cash-summary"` and `legacy: false`, and `command-palette.tsx`'s "Cuadre de hoy" has `href: "/cash-summary"` and `legacy: false`. `grep -rn '"/cuadre"' frontend/src frontend/test frontend/e2e` finds nothing.
8. On the running app at `/cash-summary`:
   - *Hoy* is pressed with no params, and the Total card's info button shows "No incluye placas anuladas" on hover and on focus;
   - `?from=2026-12-10&to=2026-12-01` shows the API's message in one top banner and no table;
   - the page has no sideways scroll at 375 px.
9. `git diff --stat origin/main` shows no change to `app/cash_summary/service.py`, `app/cash_summary/schemas.py`, `openapi.json` or `frontend/src/lib/api/schema.d.ts`.
10. Storybook has the stories of requirement 24, and `npm run storybook:a11y` passes.
11. `docs/FRONTEND.md`, `docs/WEB.md`, `README.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/DOMAINS.md`, `deploy/nginx/routes/README.md` and `CLAUDE.md` no longer describe `/cuadre` as a live Flask screen. `docs/FRONTEND.md` has a "Cash summary (`/cash-summary`)" section.
12. The PR description contains the "Review checklist" (6 points with how each was verified), the parity list and the improvements list.

## Out of scope
- Charts or new KPIs (per plate type, comparisons with a previous period, and so on).
- Any change to `app/cash_summary/api.py` (code or route summaries), `service.py`, `schemas.py`, the totals rules, the PDF layout, `openapi.json` or the generated client. If a real gap appears (for example the plate type in the missing-price list), record it as a follow-up in the PR.
- A filtered Pedidos (`/orders`) screen or a missing-price filter on `/records`: "Ver pedidos" links the individual `/records/<id>` pages.
- Moving `/records` or any other Flask screen to Next. No nginx rule other than the three locations above.
- Exporting to Excel, printing, or emailing the report.
- Editing `factory/checks.sh` or `factory/config.json`.

## Assumptions
- The URL keeps only `from` and `to` (the API's names), and a preset writes explicit dates, except *Hoy*, which clears them. The active preset is derived from the dates. This keeps one source of truth, a shared link shows exactly the range that was seen, and a bare `/cash-summary` is always today.
- Blank `from`/`to` mean today. This lets the nginx 301 forward `desde`/`hasta` with plain `$arg_` variables (an absent one arrives blank), matching both the old route and the API, which default a blank date to today.
- `/cuadre/pdf` redirects straight to `/api/cash-summary/pdf` with the same range, as intake says. The API answers the same file name, and a bookmark keeps downloading.
- The missing-price list shows order numbers only, without the plate type of today's table. The API returns only `{id, order_number}`, and intake forbids API changes. The PR's parity list records the drop.
- "Ver pedidos" opens a popover of order links instead of navigating. Intake keeps the per-order links until Pedidos moves to Next, and a popover keeps the notice to one line.
- The PDF is downloaded through the API client (blob) rather than a plain link. A plain link would show raw 401 JSON when the 5-minute access token has expired, and the client refreshes the session first.
- The "Total del rango" line is replaced by the Total KPI card, and the day tables keep their Subtotal rows. The card carries the same figure, and the copy table in `docs/FRONTEND.md` moves the voided-plates note into its tooltip.
- The nav id `cuadre` is renamed `cash-summary`. Identifiers are English, and the id is internal (only `LANDING_ORDER` and the tests use it). The Flask nav label stays "Cuadre".
- The KPI strip may show up to six cards (Total plus five methods), one over the pattern's five. The issue asks for one card per payment method, and the API returns only the methods present in the range.
- The e2e spec stubs the API on `next dev`, as every existing screen spec does. The API rules are covered by `tests/api/test_cash_summary_api.py`.
