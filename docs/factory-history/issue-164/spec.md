# Build the Inicio home dashboard and its summary API

> Issue #164: Build the Inicio home dashboard and its summary API

## Summary
- Signed-in staff will land on *Inicio* (`/`), a read-only dashboard fed by one request, `GET /api/dashboard`.
- Every block and every KPI is computed and sent only to users who hold its permission, and left out otherwise.
- No migration: new counts are added to the domain that owns the data. The dashboard package holds no SQL.
- The production board gets two small URL filters (status and overdue), because the dashboard links to them.
- The chart is plain SVG, with no new dependency. The other choices are listed under Assumptions.

## Context

**Back end**
- Domain APIs follow `docs/WEB.md`, "Domain API pattern": `app/<domain>/api.py` (an `APIBlueprint`), `schemas.py` and `service.py`. They are registered and CSRF-exempted in `app/web/app.py`, with `Cache-Control: no-store` set in an `after_request`. `app/cash_summary/api.py` is a good read-only model.
- `app/shared/auth.py`: `@authenticated` accepts any valid token and answers the JSON 401 under `/api`. Its docstring says "Only for `/`". `has_permission()` and `signed_in_user().perms` read the token, not the database.
- `app/cash_summary/service.py`: `build_cash_summary(conn, desde=, hasta=)` gives `grand_total`. Its SQL is in `app/orders/repository/plates.py` (`cash_summary_buckets`, without voided or annulled plates), reached through `app/orders/service.py`. There is no order count today. `orders.service.pesos()` rounds half up, like the cash summary API.
- `app/production/repository.py`: `count_by_production_status`, the `_NOT_FULLY_VOIDED` rule (an order whose plates are all voided is off the board) and `_STATUS_CHANGED_AT`. `app/production/service.py` has `bogota_day_start()`, `event_type()` and `PRODUCTION_STATUS_LABELS`. The board shows delivered orders that changed status today.
- `app/declarations/repository.py`: `count_declarations_by_stage` (stage `to_review`). `app/orders/repository/plates.py`: `review_rows` lists plates with `is_possible_duplicate = true`.
- `app/inventory/repository.py`: `inventory_view` gives `available` per material, which can be negative. `app/pricing/service.py`: `list_prices` gives `updated_at` and `updated_by`; only the latest change of each type is stored.
- `production_orders.created_by` and `production_order_events.user_id` are nullable user ids. Users have a username and no full name.
- Timestamps are stored as naive UTC (`app/shared/timezones.py`). The existing APIs serialize them without an offset.
- `app/web/navigation.py`: `landing_url()` gives the first `NAV_ITEMS` entry a user may open. Only Flask's `index()` uses it, and the proxy already sends `/` to Next (`deploy/nginx/routes/shell.conf`).

**Front end**
- `frontend/src/app/(app)/page.tsx` renders `LandingRedirect` (`features/shell/components/landing-redirect.tsx`), which redirects to the first entry of `LANDING_ORDER` in `features/shell/nav.ts`, or shows `NoPermissionState`. `login-screen.tsx` already goes to `/` without `next`.
- `nav.ts` feeds the sidebar (`sidebar-nav.tsx`) and the palette (`command-palette.tsx`). Every `NavItem` has a required `permission` and every group a label. A `legacy` entry is a Flask page and must be a plain `<a>`: `next/link` would end on Next's not-found page.
- Board: `features/production/url-state.ts`, `components/production-content.tsx`, `production-view.tsx` and `production-filters.tsx`. `ProductionOrderFilters` and `useProductionOrders` already accept `status`, `delivery_from` and `delivery_to`, and the API takes several statuses separated by commas, so no API change is needed. `STATUS_TONES` is in `production-table.tsx`.
- Reuse: `PageHeader`, `StatusBadge`, `EmptyState`, `Skeleton` and the skeleton variants, `Can` / `usePermission` / `useSession`, `StatusMessage`, `retryUnlessClientError`, `lib/format.ts` and `lib/dates.ts`. `features/inventory/components/consumption-bar.tsx` shows the native `<progress>` pattern, which needs no inline style.
- Unit tests live in `frontend/test/`. The e2e specs in `frontend/e2e/` stub the API with `page.route` on `next dev`; `login.spec.ts` runs only against the full stack.
- Content starting point: `prototypes/dashboard.js`, route `#/inicio`. It is a prototype, not a specification.

**Open PRs.** #255 moves the orders list to `/orders` and #257 moves the declarations review to `/declarations`. Neither is in this base. Both touch `nav.ts`.

**Design references (21st.dev, ideas only, no code)**
- App Dashboard Layout, https://21st.dev/@shadcnstore/components/app-1: page order (KPI row, main chart, then supporting cards) and quiet density.
- Stats cards, https://21st.dev/@hasral/components/dashral-stats-cards: KPI tile hierarchy (label, figure, one comparison line). Leave out the sparklines and icon chips.
- Trend Card, https://21st.dev/@ravikatiyar162/components/trend-card: one-series bars with the active bar and its value highlighted.
- Recent Activity Card, https://21st.dev/@olewandowski1/components/activity-1: feed rows with avatar, sentence and right-aligned time, split by hairlines.
- API Usage Meter Card, https://21st.dev/@cnippet-dev/components/v-meter-8: name and "value / limit" above a thin bar, for *Láminas*.

## Requirements

### API
1. New package `app/dashboard/` with `api.py`, `schemas.py` and `service.py`, registered like the other APIs. It has no repository and no SQL, and calls only the `service` modules of `orders`, `production`, `cash_summary`, `declarations`, `inventory` and `pricing`. None of them imports `app.dashboard`.
2. `GET /api/dashboard` uses `@authenticated` (update that decorator's docstring): 200 for any signed-in user, 401 JSON without a token, `Cache-Control: no-store`.
3. A block or KPI the user may not see is neither queried nor present as a key, not even as `null`. A user with no matching permission gets `{}`. A value that is unknown inside a permitted block (such as `actor`) stays as `null`.
4. "Today" is computed once per request, in `America/Bogota`, and passed to every service.
5. Response blocks:

| Key | Permission | Content |
|---|---|---|
| `kpis.orders_today` | `records.view` or `production.view` | `count` of orders with today's `order_date`, and `difference` with yesterday |
| `kpis.plates_to_deliver` | `records.view` or `production.view` | `plates`: summed quantity in undelivered orders; `orders`: the orders that contribute to it |
| `kpis.overdue_deliveries` | `production.view` | `count` of undelivered orders with `delivery_date` before today |
| `kpis.cash_today` | `cash_summary.view` | `total` in whole pesos and `orders` |
| `production` | `production.view` | `pending`, `in_progress`, `ready`, `delivered_today` |
| `plates_by_day` | `records.view` | 14 `{date, count}`, oldest first, ending today, zeros included |
| `attention` | any permission of requirement 8 | list of items, possibly empty |
| `blanks` | `inventory.manage` | per lámina category: `category`, `available`, `threshold` |
| `activity` | any permission of requirement 9 | the 10 newest events, possibly empty |

6. Counting rules:
   - Order counts leave out fully voided orders, with the board's rule.
   - Plate counts add up `quantity` and leave out voided and annulled plates.
   - `plates_by_day` groups by the Bogotá day of `plates.created_at`, not by order date.
   - `delivered_today` follows the board's rule: delivered, with its last status change today in Bogotá.
7. `cash_today.total` comes from `build_cash_summary` for today and equals `total` in `GET /api/cash-summary`. `orders` counts distinct orders with at least one plate that is neither voided nor annulled; an unpriced plate still counts its order.
8. `attention` items are `{kind, count, href, category, available}`. `kind` is an open string in the contract. An item appears only when there is something to attend to:

| `kind` | Permission | Content |
|---|---|---|
| `overdue_deliveries` | `production.view` | `count` equal to the KPI, link to `/production?overdue=true` |
| `declarations_to_review` | `declarations.review` | `count` of stage `to_review`, link to the review list (its default tab) |
| `possible_duplicates` | `duplicates.review` | `count` of the plates `/review` lists, link to it |
| `low_blanks` | `inventory.manage` | one item per category with `available` under its threshold; `category` and `available` set, `count` null, link to `/inventory` |

   `category` and `available` are null for the other kinds.
9. `activity` items are `{actor, text, at, href}`. `actor` is the username or null. `text` is Spanish: it continues the actor's name, or stands alone without one. Each source returns at most 10 rows in one query; the service merges them by time, newest first, and keeps 10.

| Source | Permission | With actor / without actor | Link |
|---|---|---|---|
| Order created | `records.view` | "guardó el pedido 4127" / "Pedido 4127 guardado" | the order |
| Step forward | `production.view` | "pasó el pedido 4127 a Lista para entregar" / "Pedido 4127 pasó a Lista para entregar" | `/production?order=<id>` |
| Step back | `production.view` | "devolvió el pedido 4127 a En realización" / "Pedido 4127 volvió a En realización" | `/production?order=<id>` |
| Declaration received | `declarations.review` | always without actor: "Declaración #12 recibida" | the declaration |
| Price change | `pricing.manage` | "cambió el precio de MOTO PARTICULAR" / "Precio de MOTO PARTICULAR cambiado" | `/prices` |

10. `at` is ISO 8601 with an explicit UTC offset, so the browser never reads it as local time. Rows with no timestamp are left out.
11. `app/inventory/service.py` gets `LOW_STOCK_THRESHOLDS`: 50 for each `INVENTORY_CATEGORIES` entry. "Under" means strictly less than.
12. The number of SQL queries is constant as data grows, and at most 20 for an admin. Values used by two blocks (overdue, stock) are queried once.
13. `openapi.json` and `frontend/src/lib/api/schema.d.ts` are regenerated and committed.

### Landing and navigation
14. `/` renders *Inicio* instead of redirecting. A user who can open no screen still gets `NoPermissionState`, and no dashboard request is made.
15. *Inicio* (`/`) is the first sidebar entry, above the groups and without a group heading, and is in the palette's "Ir a". It shows to every user who can open at least one screen, and is active only on `/` exactly.
16. `LANDING_ORDER` and Flask's `landing_url()` stay equal and now mean "the first screen after *Inicio*": the link of requirement 17, and Flask's `index()` when it runs without the proxy. Update their comments and docstrings, and the comment in `login-screen.tsx`.
17. A user with a screen but no dashboard block (for example, only `orders.capture`) sees the greeting and one link, "Ir a <screen label>", to their first screen. No dashboard request is made.

### Screen
18. **Page pattern: Dashboard / Overview** (`page-patterns`): read-only, every action links out, no filters, four KPI tiles at most. The route stays thin. The screen lives in `frontend/src/features/dashboard/` (`api/`, `components/`, `index.ts`), following `docs/FRONTEND.md`, "Rules" and "Design workflow".
19. `useDashboard()` makes the one request, refetches every 60 seconds and on window focus, and keeps the last data when a refresh fails.
20. Page head: "Buenos días, <username>" (05:00 to 11:59), "Buenas tardes" (12:00 to 18:59) or "Buenas noches", all in Bogotá time; the date in words ("Miércoles 26 de noviembre"); and the link *Cuadre de hoy* to `/cash-summary` only with `cash_summary.view`.
21. KPI tiles, with real singulars and plurals:
   - *Pedidos hoy*: "3 más que ayer", "2 menos que ayer" or "Igual que ayer".
   - *Placas por entregar*: "En 7 pedidos".
   - *Entregas vencidas*: in the danger color with a link to the overdue board when above 0; otherwise "Sin entregas vencidas".
   - *Caja de hoy*: `formatCurrency` and "14 pedidos".
22. *Producción*: *Por realizar*, *En realización*, *Lista para entregar* and *Entregadas hoy*, each with its `StatusBadge` tone and count, linking to `/production?status=<status>`; plus *Abrir tablero*.
23. *Placas registradas*, "Últimos 14 días": one series in plain SVG using tokens.
   - Hover or focus shows "23 placas · 26/11" ("1 placa · ..."). The last bar's value is always labeled. Axis text is readable at 375 px.
   - The chart is one tab stop; the arrow keys, Home and End move between bars. Each bar has its value and date as accessible name.
   - *Ver como tabla* / *Ver gráfico* switches to a table of the same 14 days.
   - 14 zeros show an empty axis, with no broken scale.
24. *Requiere atención*: one row per item with icon, text and count, linking to `href`. Low stock reads "Lámina PÚBLICO baja: 18". An unknown `kind` is skipped without an error. An empty list shows "Todo al día".
25. *Láminas*: per category, the stock and its threshold as text, and a native `<progress>` of stock against threshold, clamped from 0 to 100 %. Under the threshold it is in the danger color and also says "Stock bajo". A link goes to the inventory.
26. *Actividad reciente*: avatar initials (a neutral icon without an actor), text and relative time: "hace un momento", "hace 5 min", "hace 3 h" (same Bogotá day), "ayer", then `dd/mm/yyyy`. Empty: "Sin actividad reciente".
27. Date, day-month and relative-time formatting goes in `src/lib/format.ts`, with tests.
28. Each block is absent without its permission, has its own skeleton, and shows the error with *Reintentar* when the first load fails, while the page head stays. Each block also has its own error boundary, so a render error in one leaves the others working.
29. Links to Flask pages are full page loads and links to Next screens use `next/link`. The decision comes from the `legacy` flags in `nav.ts` through one helper exported by `@/features/shell`, not from a second list.
30. Layout: two columns from `lg`, one below, with no sideways scroll at 375 px. If only one column has blocks, it takes the full width. DOM order matches visual order. Light and dark both meet AA contrast.

### Production board filters
31. `/production` accepts `status` (one of the four statuses) and `overdue=true` in its URL, in both views. Overdue means undelivered with a delivery date before today in Bogotá, sent to the existing API as the three undelivered statuses and `delivery_to` = yesterday. With a date range also set, the earlier end date applies. `overdue` wins over `status`.
32. An active one is visible as text ("Estado: Lista para entregar" / "Entregas vencidas") with a button to remove it. It counts as an active filter, and *Limpiar filtros* clears it. No new control to choose a status is added.

### Tests and docs
33. Add pytest coverage in `tests/api/test_dashboard_api.py` and for the new domain queries, Vitest coverage in `frontend/test/`, stories for each presentational component and its states, and `frontend/e2e/dashboard.spec.ts` (stubbed API). Update the tests that expect the old landing: `shell.spec.ts`, `login.spec.ts`, `shell.test.tsx`, `shell-nav.test.ts`.
34. Docs:
   - `docs/FRONTEND.md`: an "Inicio (home dashboard)" section under "Screens" (blocks, permissions, endpoint, thresholds, chart choice), plus the "App shell" landing text and the production URL state.
   - `docs/MIGRATION_PLAN.md`: `GET /api/dashboard` in the API table, and `dashboard/` in the target layout.
   - `docs/WEB.md`: the `/` route, the landing text and the endpoint.
   - `docs/ARCHITECTURE.md` and `CLAUDE.md`: the new package.
   - `frontend/README.md`, `deploy/nginx/routes/README.md`, the comment in `shell.conf` and the `app/web/app.py` docstring, where they describe the landing or list the APIs.
35. The PR description has a "Review checklist" section (the six points of `docs/FRONTEND.md`, "Mandatory review", each with how it was verified) and lists the improvements made over the issue, docs and prototype with their reasons, or says there were none.

## Acceptance criteria
1. `pytest tests/api/test_dashboard_api.py` shows, by exact key sets:
   - an admin gets every block and KPI;
   - a user with only the three `production.*` codes gets no `cash_today`, `plates_by_day` or `blanks`, and only production items in `attention` and `activity`;
   - the seeded `production` role also gets `plates_by_day` and order activity, through `records.view`;
   - a user with only `cash_summary.view` gets exactly `{"kpis": {"cash_today": ...}}`;
   - a user with only `orders.capture` gets `{}`;
   - no token answers 401 JSON.
2. Same file: `plates_by_day` has 14 consecutive days ending today in Bogotá, zeros included. A plate created at 03:00 UTC falls on the previous Bogotá day. Quantities add up, and voided and annulled plates don't count.
3. Same file: `cash_today.total` equals `total` of `GET /api/cash-summary` for today, with priced, unpriced, voided and annulled plates present; `orders` follows requirement 7.
4. Same file: overdue counts an undelivered order dated yesterday, but not one dated today, one without a date, a delivered one or a fully voided one.
5. Same file: a category with 49 available gives a `low_blanks` item, and one with 50 doesn't. A negative stock is returned as is.
6. Same file: `activity` has at most 10 items, newest first, covers each source of requirement 9 with and without an actor, and every `at` carries a UTC offset.
7. Same file: the number of executed SQL statements for an admin is the same with 1 order and with 50 (with plates and events), and is at most 20.
8. `grep -rnE "SELECT|.execute(|repository" app/dashboard` finds no SQL and no repository import, and `grep -rn "app.dashboard" app --include=*.py` finds only the package itself and `app/web/app.py`.
9. `dashboard.spec.ts`: after signing in without `next` (stubbed), the URL is `/` and the greeting shows. An admin sees every block. A production-only user sees neither *Caja de hoy* nor *Cuadre de hoy*.
10. `dashboard.spec.ts`: clicking *Lista para entregar* opens `/production?status=ready`, and the board asks the API for `status=ready` and shows the filter. The overdue link opens `/production?overdue=true`. *Limpiar filtros* removes either from the URL.
11. `dashboard.spec.ts`: *Ver como tabla* lists 14 days; a bar reached with Tab and the arrow keys shows its tooltip; axe finds no violations in light and dark at 1280 px and 768 px; the page has no sideways scroll at 375 px.
12. Vitest: a failed first load shows the error with *Reintentar* in the blocks and keeps the page head; a block that throws leaves the others on screen; a failed refresh keeps the data.
13. Vitest: no permissions shows "Sin permisos"; only `orders.capture` shows the greeting and "Ir a Punto de venta". Neither calls `/api/dashboard`.
14. Vitest: *Inicio* is the first sidebar entry and is in the palette. A Flask `href` renders a plain link and a Next one goes through the router.
15. Vitest: singular, plural and zero texts of the KPIs and tooltip, the greeting at each boundary hour, the long date and each relative-time form.
16. `pytest tests/api/test_openapi.py` passes, and `cd frontend && npm run gen:api:check` passes.
17. `cd frontend && npm run lint && npm run typecheck && npm run test -- --run && npm run build` passes, and `package.json` has no new dependency.
18. The docs of requirement 34 contain the described text. `docs/FRONTEND.md` has the "Inicio" section and `docs/MIGRATION_PLAN.md` lists `GET /api/dashboard`.
19. The PR description meets requirement 35.

## Out of scope
- Attention items for customer pedidos and Siigo transfers (phases 7 and 8), including the prototype's rows for them.
- New tables, migrations or indexes, an audit log, and thresholds stored in the database or editable on screen.
- Other charts, KPI tiles or date filters, and any editing from the dashboard.
- A status picker or any other new board control, and changes to the production API.
- Moving the orders, declarations or duplicates screens, and changes to the Flask navigation bar.
- Fixing the missing UTC offset in the existing APIs. Other improvements beyond this screen and the board filter go in the PR description as follow-ups.
- Edits to `factory/checks.sh` or `factory/config.json`.

## Assumptions
- **Thresholds are 50 for each category.** The issue sets this value and leaves it for the owner to confirm in the PR.
- **The seeded production role sees the chart and order activity.** The issue says this user gets "only" production data, but the role holds `records.view`, and the issue's per-block permissions are the precise rule.
- **`api.py`, not `routes.py`.** The issue names `routes.py`, but every JSON API in the repo uses `api.py`.
- **`low_blanks` has a null `count` and two extra fields.** Stock can be 0 or negative, which doesn't fit "count above 0".
- **Fully voided orders don't count in the order KPIs.** This matches the board, so the numbers agree with the screen they link to.
- **`landing_url()` keeps its order.** Behind the proxy `/` is already Next, so Flask only needs the same "first screen" rule for running alone. Changing it to `/` would make `index()` redirect to itself.
- **The greeting uses the username.** Users have no full name in the schema.
- **Greeting hours are 05:00, 12:00 and 19:00.** The issue gives none; these are common usage in Colombia.
- **Declarations show only their number in the feed.** It is enough to open them, and it keeps the declarant's personal data off the home page.
- **The stock bar is full at the threshold.** The schema has no maximum stock to measure against.
- **Plain SVG instead of Recharts.** One series of 14 bars doesn't justify a dependency, and keyboard access and tokens stay under our control.
- **Links use this base's addresses** (`/records/<id>`, `/declaraciones`, `/review`). If #255 or #257 merges first, the builder uses the new ones after updating the branch.
