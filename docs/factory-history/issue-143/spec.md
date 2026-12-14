# Production board in Next.js, Jinja board retired

> Issue #143: Build the production board in Next and retire the Jinja board

## Summary
- `/production` becomes a Next.js kanban board (pattern 6, Kanban / Board) with a list view, filters in the URL, a wall-display mode, one-click and drag moves with Undo, and delivery through the existing `DeliveryPanel`.
- The Flask `GET /produccion`, `POST /produccion/<id>/advance` and `/undo` routes and `production.html` are deleted. `/produccion/<id>` stays on Flask, read-only.
- nginx sends `/production` to Next and redirects `/produccion` with a 301. Both navs (Flask and `nav.ts`) point at `/production`.
- No API change: `app/production/api.py` already lists, filters, advances, undoes and delivers.
- Scope follows intake as written. The order detail panel is the next task.

## Context

**API (unchanged, `app/production/api.py`, models in `app/production/schemas.py`):**
- `GET /api/production-orders` takes `status` (comma list), `customer` (substring, `ILIKE`), `delivery_from` / `delivery_to` (YYYY-MM-DD), `q` (order number or plate) and `delivered_since`. Delivered orders are listed only from today in Colombia by default. It returns `ProductionOrderList` of `ProductionOrderSummary` (`id, order_number, customer, plates[{plate_number, plate_type}], delivery_date, has_declaration, status, status_changed_at`). The summary has no `order_date`.
- `POST /api/production-orders/{id}/events` takes `{type: "advance"|"undo", expected_status}`. It answers 200 `ProductionOrderOut`, 403 when `may_advance` / `may_undo` deny, 409 `status_changed` (with `current_status` and a Spanish message), and 409 `signature_required` for an advance from `ready`.
- `POST .../delivery` is the signed delivery. The front end already calls it through `useDeliverOrder`.
- Step permissions are in `app/production/service.py` (`may_advance`, `may_undo`, `MANAGE_PERMISSION`, `DELIVER_PERMISSION`). `production.manage` may make every step forward and back. `production.deliver` may only advance from `ready` and undo from `delivered`.

**Front end (`frontend/`):**
- `src/features/production/` already holds `productionKeys` (`api/production-keys.ts`), `useProductionOrder`, `useDeliverOrder` (its success toast already offers *Deshacer*, which posts `undo` from `delivered`), `DeliveryPanel({orderId, open, onClose})`, `context/delivery-draft-context.tsx` (the context pattern to copy: a Provider, a `useX()` that throws outside it, a memoized value), and `schemas.ts` (`PRODUCTION_STATUS_LABELS`, and a `ProductionOrderFilters` type to extend).
- Screen patterns to copy: `src/features/customers/components/customers-view.tsx` (`nuqs` `useQueryStates`, `FilterBar`, `DataTable`), `customers-screen.tsx` (the permission gate with `StatusMessage`), and `src/app/(app)/customers/{page,loading,error}.tsx` (a thin route inside `Suspense`).
- Shared components: `components/plate.tsx` (`<Plate number type>`), `status-badge.tsx` (tones), `filter-bar.tsx`, `date-range-picker.tsx`, `data-table/`, `empty-state.tsx`, `page-header.tsx`, `confirm-dialog.tsx`, `skeleton-variants.tsx`, `toast.ts` (`toastSuccess(msg, {undo})`, `toastError`). `lib/format.ts` has `formatDate` and `formatPlate`, `lib/dates.ts` has `todayInBogota`, and `lib/auth` has `usePermission` and `<Can>`. `@dnd-kit/core` is already a dependency (it is unused so far and includes `KeyboardSensor`).
- `src/features/shell/nav.ts`: the `produccion` entry is `legacy: true`, href `/produccion`, and `LANDING_ORDER` mirrors `app/web/navigation.py`. Tests that expect `/produccion`: `frontend/test/shell-nav.test.ts`, `frontend/test/shell.test.tsx` and `frontend/e2e/shell.spec.ts`.
- E2E specs stub the API on `next dev` (see `frontend/e2e/inventory.spec.ts`: `page.route` stubs, `signIn`, an in-memory store, AxeBuilder in light and dark, `test.skip` when `E2E_BASE_URL` is set).

**Flask (to retire or adjust):**
- `app/production/routes.py`: `production()` (`GET /produccion`, status tabs, `q` search), `advance`, `undo`, `_move`, `STATUS_FILTERS`, `COUNTED_STATUSES` and `ADVANCE_LABELS`. `order_detail`, `declaration_file` and `declaration_card_photo` stay, with `_render_detail`.
- `app/web/templates/production.html` is deleted. `production_detail.html` has the advance/undo forms (lines 59-80) and `url_for('production.production')` in its back link (line 191). `_production_badge.html` is still used by the detail, records and declarations pages and stays.
- `app/web/navigation.py`: the `NAV_ITEMS` entry `"production.production"` is used by `_nav.html` and `landing_url()`.
- Tests: `tests/web/test_production.py` (board, advance and undo tests), `tests/web/test_login.py` lines 115-129 (landing `/produccion`, nav read from `/produccion`), `tests/api/test_users_api.py` line 223 (`user.get("/produccion")`), and `tests/test_nginx_conf.py` (one test per route file).
- nginx: `deploy/nginx/routes/*.conf` and their `README.md`. `prices.conf` is the pattern for an exact route plus a 301 redirect.

**Docs that describe the board:** `docs/PRODUCTION.md` (intro and routes table, lines 100-107), `docs/FRONTEND.md` ("Production (`/produccion` today)", line 353), `docs/WEB.md` (around line 503, "same rule as the Jinja `/produccion` board"), `docs/DATABASE.md` (line 833, "unsigned until the Next board replaces it"), `README.md` (lines 49-52), `deploy/nginx/routes/README.md`, the docstrings of `app/web/app.py` (lines 32-33), `app/production/__init__.py` and `app/production/routes.py`, and `CLAUDE.md` ("shares the step permissions ... with the Jinja board").

**Design references (21st.dev, structure only; build with the project's tokens):**
1. Kanban Board (Spectrum UI): https://21st.dev/@arihantcodes_1f7b8c4d/components/kanban-board. Reference for the column header with a count pill, a card with a footer meta row (date), and a grip affordance.
2. Kanban Board (Liro UI): https://21st.dev/@uvain/components/kanban-board. Reference for due-date badges in the warning tone ("Tomorrow" in amber), dense cards, and columns that scroll horizontally.
3. Kanban (Hover.Dev): https://21st.dev/@TomIsLoading/components/kanban. Reference for a quiet dark board with minimal headers and right-aligned counts, the direction for wall-display mode.
4. Kanban (Kibo UI): https://21st.dev/@haydenbleasel/components/kanban. Reference for a shadcn plus dnd-kit column and card structure.
5. Kanban Board (Dice UI): https://21st.dev/@diceui/components/kanban. Reference for a dnd-kit drag overlay and keyboard-accessible dragging.

## Requirements

**Route and screen**
1. Page pattern: **6, Kanban / Board**. The list view is a view mode of the same page, not a new page.
2. `frontend/src/app/(app)/production/{page,loading,error}.tsx` are thin, like `customers/`. `page.tsx` renders `ProductionScreen` from `@/features/production` inside `Suspense`, and `loading.tsx` is a board skeleton (header, filter bar, four column frames). `ProductionScreen` shows `StatusMessage` ("Sin permiso para esta pantalla") without `production.view`, like `customers-screen.tsx`.
3. The screen lives in `src/features/production/` (`api/`, `components/`, `context/`, `schemas.ts`, `index.ts`). It follows `docs/FRONTEND.md` "Rules": one component per file under about 150 lines, a component either fetches or renders, design tokens only, light and dark mode, and imports only in the `app → features → components → components/ui` direction.

**Data**
4. Add `useProductionOrders(filters)` (`GET /api/production-orders`) under `productionKeys.list(filters)`, with `refetchInterval: 30_000` and `refetchOnWindowFocus: true`. Extend `ProductionOrderFilters` with `customer`, `delivery_from`, `delivery_to` and `q`. Add a type for `ProductionOrderSummary` in `schemas.ts`.
5. Add a move mutation, for example `useMoveOrder()`, that posts `events` with `{type, expected_status}`:
   - Optimistic: in `onMutate` it moves the card in every cached `productionKeys.lists()` query.
   - On error it rolls back. A `409` shows the API's `message` with `toastError` and invalidates the lists. Any other error shows its message.
   - On success it invalidates `productionKeys.all` and shows a `toastSuccess` naming the order and its new state (for example "Pedido 1234 pasó a En realización"). The toast's *Deshacer* posts the opposite step from the new status.
6. Add `mayAdvance(status, permissions)` and `mayUndo(status, permissions)` in `features/production`, mirroring `may_advance` / `may_undo` in `app/production/service.py` exactly. Cover them with Vitest.

**Board**
7. Four columns in order: *Por realizar* (`pending`), *En realización* (`in_progress`), *Lista para entregar* (`ready`), *Entregada* (`delivered`, today only, the API default). Each column header shows the number of cards it holds after filtering. Columns stay visible when empty, with a one-line empty message (no create action: orders come only from the point of sale).
8. The card shows:
   - the N.º de pedido as a plain `<a href="/produccion/<id>">` (a full page load to the Flask detail; the card itself is not one big link);
   - the customer, with long names truncated and the full text available;
   - the plates through `<Plate>`, showing at most 3 and then "y N más" with a real plural; a plate with a null number shows its type;
   - a delivery-date badge with `formatDate`: `danger` tone when before today in Bogotá (`todayInBogota`), `warning` when today, neutral otherwise, and none when null;
   - a declaration indicator when `has_declaration` (an icon with a text label or an accessible name, for example "Con declaración").
9. Forward action button on the card, shown only when `mayAdvance`:
   - `pending`: "Empezar realización"; `in_progress`: "Marcar lista para entregar" (the `ADVANCE_LABELS` copy). These post `advance` through the move mutation.
   - `ready`: "Entregar", which opens `DeliveryPanel` for that order and never posts `advance`. `DeliveryPanel` and `useDeliverOrder` are reused unchanged, including their Undo toast.
10. Dragging with `@dnd-kit/core` (pointer and `KeyboardSensor`, with screen-reader announcements in Spanish):
    - A card dropped on the next column makes the same move as the button: `advance`, or `DeliveryPanel` when going from *Lista para entregar* to *Entregada*.
    - A card dropped on the previous column posts `undo` when `mayUndo`.
    - Any other drop does nothing and the card returns.
    - Cards the user may not move are not draggable.
11. Back steps have a keyboard path besides dragging: a card actions menu (an icon button with an accessible name) with "Devolver a <estado anterior>", shown only when `mayUndo`. Undoing from *Entregada* first opens `ConfirmDialog` saying the signed delivery will be voided, and its success toast has no *Deshacer*. The other back steps are immediate and their toast's *Deshacer* advances again.
12. A user with only `production.view` sees the board read-only: no buttons, no menu, no dragging.
13. Narrow screens: the columns scroll horizontally (snap), the page never scrolls sideways, and no column is hidden. Usable from 375 px to 1280 px.

**State**
14. URL state through `nuqs` `useQueryStates`: `view` (`board` by default, or `list`), `q`, `customer`, `from` and `to` (the delivery-date range), and `display` (`wall` or absent). Filters apply to both views and go to the API.
15. A `ProductionBoardProvider` in `features/production/context/` holds client-only state: whether the filters panel is open, the selected order (the one whose `DeliveryPanel` is open), and the drag state (the active card). It exports the provider plus `useX()` hooks that throw outside it, with state and dispatch split or split by concern, and memoized values. It never holds server data or URL state.
16. Filters: the `FilterBar` search (`q`, placeholder about order number or plate) is always visible. A "Filtros" control opens the customer text field and the `DateRangePicker` for the delivery date, and "Limpiar filtros" clears them. Controls are 44 px tall, as in `docs/FRONTEND.md` "Shared list components".

**List view and wall display**
17. List view: a `DataTable` with the columns N.º de pedido, Cliente, Placas (`<Plate>`), Entrega (badge as on the card), Declaración and Estado (`StatusBadge` with `PRODUCTION_STATUS_LABELS`). Clicking a row or pressing `Enter` goes to `/produccion/<id>` as a full page load. It has loading, empty, filtered-empty and error slots.
18. Wall-display mode (`?display=wall`):
    - The board renders in a full-viewport layer above the shell, so no sidebar or top bar shows.
    - It uses larger type and plate sizes from the tokens, and cards are read-only (no buttons, menu or drag).
    - A visible "Salir de pantalla grande" button returns to the normal board.
    - It refreshes every 30 s, also while the tab is in the background.
    - A toggle in the header ("Pantalla grande") enters the mode.
19. Loading, error (message plus "Reintentar") and empty states stay inside the board frame. Copy follows `docs/FRONTEND.md` "Writing the interface": "tú", verb plus object on buttons, real plurals, no em dashes or exclamation marks, and stored values as stored.

**Retire the Jinja board**
20. Delete `app/web/templates/production.html`. In `app/production/routes.py`, delete `production()`, `advance`, `undo`, `_move`, `STATUS_FILTERS`, `COUNTED_STATUSES` and `ADVANCE_LABELS`, plus the imports that become unused. Keep `PRODUCTION_STATUS_LABELS`, `order_detail` and the two photo routes. `_render_detail` no longer computes `can_advance`, `can_undo`, `advance_label` or `error`.
21. `production_detail.html`: remove the actions block (the advance and undo forms and the error banner for them), so the page has no state buttons, and point the back link at the literal `/production`. Keep the "Orden entregada" status text only if it still reads naturally without the buttons.
22. `app/web/navigation.py`: the entry becomes `("/production", "Producción", "production.view", ("production.order_detail",))`, so `landing_url()` and `_nav.html` link to `/production` and the detail page still highlights it.
23. Tests:
    - Delete the `tests/web/test_production.py` tests of the board list, advance and undo (the API tests in `tests/api/test_production_api.py` cover the rules).
    - Keep the detail, photo, declarations and records tests, and add one asserting that the detail page has no advance or undo form and that its back link is `/production`.
    - Add one asserting that `GET /produccion`, `POST /produccion/<id>/advance` and `POST /produccion/<id>/undo` answer 404 or 405 (not 200 or a redirect).
    - Update `tests/web/test_login.py` (landing is `/production`, and the nav check reads another Flask page) and `tests/api/test_users_api.py` line 223.
24. `nav.ts`: the entry becomes `{ id: "production", label: "Tablero", href: "/production", legacy: false, ... }` and `LANDING_ORDER` uses `"production"` in the same position. Update `frontend/test/shell-nav.test.ts`, `frontend/test/shell.test.tsx` and `frontend/e2e/shell.spec.ts`.

**nginx**
25. Add `deploy/nginx/routes/production.conf` with a header comment like the others:
    - `location = /production { proxy_pass $front; }`
    - `location = /produccion { absolute_redirect off; return 301 /production; }`
    - Nothing for `/produccion/`, so the detail and photos stay on Flask.
    - Add a `tests/test_nginx_conf.py` test like `test_prices_is_routed_to_next_and_the_old_url_redirects`, and a bullet to `deploy/nginx/routes/README.md`.

**Tests, stories, docs**
26. Vitest:
    - the board refetches after 30 s (fake timers);
    - `mayAdvance` / `mayUndo` tables;
    - the card shows or hides actions by permission;
    - an optimistic move rolls back and shows the API message on a mocked `409`;
    - the column count matches its cards, and the badge tone follows the date;
    - the button and the drag from *Lista para entregar* open `DeliveryPanel` and post no `events`.
27. Storybook stories for the card (overdue, today, no date, declaration, many plates, long customer, read-only, wall size), the column (empty, one card, many cards) and the list table, each in light and dark.
28. Playwright `frontend/e2e/production.spec.ts`, stubbing the API like `inventory.spec.ts`:
    - a `production.manage` user advances a card with the button, then by dragging (keyboard drag is acceptable), and *Deshacer* returns it;
    - moving a card from *Lista para entregar* opens the delivery panel, a signature is drawn on the canvas, and after *Confirmar entrega* the card is in *Entregada*;
    - *Deshacer* on the delivery toast posts `undo` from `delivered`;
    - a `production.view`-only user sees no buttons;
    - an axe scan of the board is clean in light and dark.
29. Docs:
    - `docs/PRODUCTION.md`: intro and routes table; remove the three deleted routes, say the board is the Next `/production`, and say the detail is read-only.
    - `docs/FRONTEND.md`: rename the section to "Production (`/production`)" and describe the board, the URL state, the provider, the wall mode and the back-step menu.
    - `docs/WEB.md`: drop the Jinja-board reference.
    - `docs/DATABASE.md` line 833: unsigned deliveries came from before `0021` or the retired Jinja advance.
    - `README.md`, `deploy/nginx/routes/README.md`, and the docstrings in `app/web/app.py`, `app/production/__init__.py` and `app/production/routes.py`.
    - `CLAUDE.md`: `app/production/` holds the detail page and the JSON API; the step permissions are shared by the API and the Next board.
30. The PR description has the "Review checklist" (the 6 points of `docs/FRONTEND.md` "Mandatory review", each with how it was verified), the parity list (every field and action of `production.html`, `_production_badge.html` and `routes.py`, and where it went or why it was dropped), and the improvements over the issue and docs, each with its reason.

## Acceptance criteria
1. `cd frontend && npx playwright test e2e/production.spec.ts` passes. A production user advances a card by button and by drag, and *Deshacer* returns it.
2. The same spec: moving a card from *Lista para entregar* (button and drag) opens the delivery panel, no `POST .../events` with `advance` from `ready` is sent, and after signing and confirming the card shows in *Entregada*. *Deshacer* on that toast sends `undo` with `expected_status: "delivered"`.
3. The same spec: the axe scans of `/production` in light and dark report no violations, and a `production.view`-only user sees no move buttons.
4. A Vitest test with fake timers shows `GET /api/production-orders` called again after 30 s.
5. A Vitest test: a mocked `409` on a move puts the card back in its column and shows the API's message.
6. `grep -rn "production.advance\|production.undo\|production.production\|production.html" app tests` finds nothing. `app/web/templates/production.html` does not exist.
7. A pytest test: `GET /produccion` and `POST /produccion/<id>/advance` and `/undo` are not served (404 or 405). `GET /produccion/<id>` is 200 with no `advance` or `undo` form and a back link to `/production`.
8. `deploy/nginx/routes/production.conf` exists with exactly the two locations of requirement 25, and `tests/test_nginx_conf.py` checks them.
9. `frontend/src/features/shell/nav.ts` has the production entry with `href: "/production"` and `legacy: false`. `app/web/navigation.py` links `/production`, and `landing_url` for a production user is `/production` (pytest).
10. On the running app, `/production?view=list` shows the DataTable, `?display=wall` shows the board with no sidebar and a "Salir de pantalla grande" button, and changing filters updates `customer`, `from`, `to` and `q` in the URL. Each state survives a reload.
11. Storybook has stories for the card, the column and the list table, and `npm run storybook:a11y` passes.
12. `docs/PRODUCTION.md`, `docs/FRONTEND.md`, `docs/WEB.md`, `docs/DATABASE.md`, `README.md`, `deploy/nginx/routes/README.md` and `CLAUDE.md` no longer describe a Jinja `/produccion` board or its advance and undo routes.
13. The PR description contains the "Review checklist" (6 points with how each was verified), the parity list and the improvements list.

## Out of scope
- The order detail panel and moving `/produccion/<id>` (or its photo routes) to Next: that is the next task. No nginx rule for `/produccion/`.
- Any change to `app/production/api.py`, `service.py`, the schemas or `openapi.json`. The API already covers the board. If a real gap appears, record it as a follow-up in the PR.
- Changing `DeliveryPanel`, `useDeliverOrder` or `SignaturePad` beyond what is needed to mount them from the board.
- Changing `_production_badge.html` or the records and declarations pages, which keep linking `/produccion/<id>`.
- Showing delivered orders older than today on the board or in the list (no `delivered_since` control). Older deliveries are found in Pedidos (`/records`).
- Adding the order date (absent from `ProductionOrderSummary`) or any new column to the API.
- Creating orders from the board, bulk moves, multi-step jumps, or reordering cards within a column.
- Editing `factory/checks.sh` or `factory/config.json`.

## Assumptions
- Wall-display mode is `?display=wall` and renders a full-viewport layer over the shell instead of changing `AppShell`. This keeps the shell untouched and lets a wall screen bookmark the URL.
- Wall mode is read-only. A wall display is watched, not touched, and accidental moves there would be hard to notice.
- The "selection" in `ProductionBoardProvider` is the order being delivered (the open `DeliveryPanel`), kept out of the URL. Delivery is a transient action that needs a signature, and a shared or reloaded link should not reopen it. The issue explicitly puts selection in the provider.
- Back steps (drag to the previous column, or the card menu's "Devolver a ...") are added. With the detail page read-only and the detail panel not built yet, the toast would otherwise be the only way to undo, a parity loss against today's "Deshacer último cambio".
- Undoing a delivery asks for confirmation with `ConfirmDialog`. It voids a signed delivery, and redoing it needs a new signature, so it cannot be undone from a toast.
- The search (`q`) is shown in both views. The API supports it, page-patterns keeps shared search across view modes, and it replaces the old board's search by order number or plate.
- The old board's status tabs, the "Todas" tab, the order date column and the full delivered history are dropped. The columns replace the tabs, the summary API has no order date, and the delivered history lives in `/records`. The PR's parity list records each one.
- The nav id `produccion` is renamed `production`. Identifiers are English, and the id is internal (only `LANDING_ORDER` and the tests use it).
- The e2e spec stubs the API on `next dev`, as every existing screen spec does. CI has no full stack for Playwright, and the API rules are covered by `tests/api/test_production_api.py`.
