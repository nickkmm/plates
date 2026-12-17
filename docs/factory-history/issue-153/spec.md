# Orders list in Next with a read-only panel, and the Jinja records list retired

> Issue #153: Build the orders list in Next and retire the Jinja records list

## Summary
- Build `/orders` in Next (`features/orders`): a DataTable over `GET /api/orders`, a filter bar whose values live in the URL, *Exportar a Excel*, and a read-only side panel opened with `?order=<id>`. The API from #145 already covers all of it, so the API doesn't change.
- Add an orders source to the command palette (Ctrl+K). Typing an order number or plate and picking a result opens that order's panel on `/orders`.
- Point `/orders` at Next in nginx. `/records` and `/records/<id>` answer 301s to the new URLs, and the shell nav entry flips to a Next link.
- Following intake's rescope, the edit page, delete and search-by-file stay on Flask as temporary pages: `GET /records/<id>/edit`, a delete button on that page, and a standalone `GET/POST /records/search-pdf` page. Only `records.html`, `_orders_table.html`, `GET /records` and the old `GET /records/<id>` are deleted.
- Every Flask link to `/records` or `/records/<id>` is re-pointed, and the Flask, Vitest, Storybook and Playwright tests and the docs are updated.

## Context

**Today (Flask, to retire):**
- `app/orders/routes/records.py`:
  - `GET /records` (`records`) renders `records.html`. With no search it shows the 50 newest orders through `_orders_table.html`. With `?q=` it shows plate matches (`search_plates_by_number`) and order-number matches (`search_orders_by_number`).
  - `GET /records/<id>` (`record_detail`) renders the edit form `record_detail.html`. It is the only way into editing. An unknown id redirects to the list.
  - `POST /records/<id>/save` (`record_save`, needs `orders.capture`) redirects to `record_detail`.
  - `POST /records/search-pdf` (`records_search_pdf`, needs `records.view`) renders `records.html` on every path.
  - `POST /records/delete` (`records_delete`, needs `records.delete`) refuses a delivered order through `_record_detail_error` with `production_service.MSG_DELIVERED_WITH_SIGNATURE`, and otherwise redirects to `records.records`.
- The only delete button is in `app/web/templates/_orders_table.html`. It uses `confirm()`, CSRF and `can('records.delete')`.
- `record_detail.html` has two links "← Volver a Registros" (`url_for('records.records', q=back_query)`) and a "Ver en Producción" link (`production.order_detail`, needs `production.view`).
- These templates also call `url_for('records.record_detail', ...)`: `cash_summary.html` (line 95), `declaration_detail.html` (line 104) and `ingest.html` (lines 47, 63, 88).
- `app/web/navigation.py`: the `NAV_ITEMS` entry `("records.records", "Registros", "records.view", ("records.records", "records.record_detail"))`. The Next screens already listed there use literal paths (`"/customers"`, `"/production"`).
- Tests that read `/records` or `/records/<id>`:
  - `tests/web/test_records.py` and `tests/web/test_records_search_pdf.py`.
  - `tests/web/test_permissions.py` (lines 82, 154, 169, 194, 214).
  - `tests/web/test_cash_summary.py`: `TestCuadreNavLink` loads `/records`, and line 155 asserts `/records/{order}`.
  - `tests/web/test_declarations.py:952` and `tests/web/test_ingest.py:1096` assert `href="/records/{id}"`.

**The API (done in #145, no change here):** `app/orders/api.py`, models in `app/orders/schemas.py`, rules in `app/orders/service.py`. See `docs/WEB.md`, "Orders endpoints".
- `GET /api/orders`:
  - Filters: `from`, `to`, `customer` (contains, on `requested_by`), `payment_method` (`PAYMENT_METHODS` in `app/shared/normalize.py`: `EFECTIVO`, `TRANSFERENCIA`, `CRÉDITO`, `OTROS`), `production_status` (`pending`, `in_progress`, `ready`, `delivered`), `q` (part of an order number or plate), the exact lookups `plate_number` / `order_number`, and `limit` (default 50, max 500).
  - It returns `OrderSummaryOut` items: id, order_number, order_date, customer, cities, plate_count, total, payment_method, production_status, is_possible_duplicate, matched_plates. A bad filter is a 400 `invalid_filter`.
- `GET /api/orders/{id}` returns `OrderOut`: the header fields, `is_voided`, `customer`, `plates` with their flags, `plate_count`, `total`, `production_status`, `events`, `delivery` and `declarations` (`[{id, status}]`).
- `GET /api/orders/export.xlsx` takes the same filters and needs `records.view`. It is a plain GET, so an `<a href>` works with the cookie, as `docs/MIGRATION_PLAN.md` says for file downloads.
- The signature PNG is `GET /api/production-orders/{id}/delivery/signature` (`records.view` or `production.view`).

**Front end to reuse** (`docs/FRONTEND.md`, "Rules", "Shared list components"):
- Reference screen moves:
  - `features/customers`: `customers-view.tsx` holds the `nuqs` URL state, the panel kept mounted while it closes, and `customer-panel.tsx` with its 404, error and loading states.
  - `features/production`: `url-state.ts`, `production-filters.tsx` with `FilterBar`, `DateRangePicker` and the presets from `lib/dates.ts`, `production-table.tsx`, `PRODUCTION_STATUS_LABELS` in `schemas.ts`, and the query-key factory `api/production-keys.ts`.
- Route files: `src/app/(app)/customers/{page,loading,error}.tsx`, which are thin (`Suspense` around the screen).
- Shared components:
  - In `src/components/`: `data-table`, `filter-bar.tsx`, `side-panel.tsx`, `date-range-picker.tsx`, `plate.tsx`, `status-badge.tsx`, `empty-state.tsx`, `page-header.tsx`, `skeleton-variants.tsx`.
  - `src/lib/format.ts`: `formatCurrency`, `formatDate`, `formatDateTime`.
  - `src/lib/api/`: the generated client `api`, plus `unwrap` and `retryUnlessClientError`.
- Permission gate: `usePermission`, and `StatusMessage` from `@/features/shell` for "Sin permiso para esta pantalla". See `customers-screen.tsx`.
- Command palette: `registerCommands` is exported from `@/features/shell` (`features/shell/commands.ts`). `components/command-palette.tsx` runs each permitted source's `getCommands(query)` through TanStack Query and opens `href` with `router.push`. No feature registers a source yet; this one is the first.
- `frontend/src/features/shell/nav.ts`: the `records` entry is `href: "/records", legacy: true`. `LANDING_ORDER` ends with `"records"` and mirrors `NAV_ITEMS`.
- `frontend/next.config.ts` already redirects `/customers/:id(\\d+)` to `/customers?customer=:id`.
- Playwright specs (`frontend/e2e/*.spec.ts`, e.g. `production.spec.ts`) stub `/api/auth/me` and the domain API on `next dev`, and run axe through `@axe-core/playwright`.

**nginx:** `deploy/nginx/routes/*.conf` with `README.md`. `production.conf` and `users.conf` are the patterns: an exact `location =` with `proxy_pass $front;`, a 301 with `absolute_redirect off;`, and a regex location on digits. `tests/test_nginx_conf.py` checks the route files statically.

**Design references (21st.dev, inspiration only, built with this project's tokens and shared components):**
1. Orders Table, https://21st.dev/@infiniterraetincelle/components/orders-table: the row anatomy of an orders list (number, customer, date, right-aligned total, status) and the newest-first framing.
2. Data Table Toolbar, https://21st.dev/@skovhm/components/data-table-toolbar: one toolbar row that holds search, filters and an *Export* button with an icon.
3. Advanced Data Table Filter Builder, https://21st.dev/@laziekiki/components/advanced-data-table-filter-builder: active filters shown as removable chips under the toolbar, with a clear-all and a result count.
4. Sheet with Scrollable Content, https://21st.dev/@shadcnspace/components/sheet-02: a right-side sheet with a fixed header and a long scrolling body, for the read-only order panel.
5. Activity Timeline, https://21st.dev/@olewandowski1/components/timeline-3: a compact vertical timeline (who, what, when) for the production events.

## Requirements

### Screen and route
1. The page pattern is **List / Index** (page-patterns pattern 1), and the order opens in a slide-over side panel on the same page, not a separate Detail page. `PageHeader` is "Pedidos". The toolbar holds the search, the filters and *Exportar a Excel*, and the table sits in its framed container.
2. Add `frontend/src/app/(app)/orders/page.tsx` (thin: metadata title "Pedidos" and `Suspense` around `OrdersScreen`), `loading.tsx` (skeleton) and `error.tsx`, following `(app)/customers`.
3. Create `frontend/src/features/orders/`:
   - `api/`: an `orderKeys` factory (`all`, `lists`, `list(filters)`, `details`, `detail(id)`), plus `useOrders(filters)` and `useOrder(id)` over the generated client.
   - `components/`, `schemas.ts` (types from `components["schemas"]` and the label maps) and `index.ts` (the public API).
   - `url-state.ts` if it helps, as in production.

   The rules apply: one component per file, under about 150 lines, and a component either fetches or renders props. Add a `context/` folder only if client state is really shared across depths. URL state stays in `nuqs` and server data in TanStack Query, never in Context.
4. `OrdersScreen` requires `records.view`. Without it, it renders `StatusMessage` "Sin permiso para esta pantalla" with one line telling the user to ask an administrator for access, as `CustomersScreen` does.

### List
5. `DataTable` over `useOrders` has these columns, in this order:
   - Fecha: `formatDate(order_date)`.
   - N.º de pedido.
   - Cliente.
   - Ciudad: the cities joined with ", ", or an empty-value mark when there are none.
   - Placas: `plate_count`, right-aligned.
   - Total: `formatCurrency`, right-aligned.
   - Forma de pago: the stored value as stored, or empty.
   - Estado: `StatusBadge` with `PRODUCTION_STATUS_LABELS`, imported from `@/features/production`.
   - A possible-duplicate marker on rows with `is_possible_duplicate`: a `warning` badge "Posible duplicado", text and not color alone.
6. A click or `Enter` on a row sets `?order=<id>`. The N.º de pedido cell gives the row a resting affordance, for example link-colored text.
7. States:
   - Loading: skeleton rows.
   - Error: the message, with *Reintentar*.
   - Empty with no filter: one line, "Todavía no hay pedidos".
   - Empty with filters: one line plus *Limpiar filtros*.

   All of them stay inside the table frame.
8. Under the table, show a result line with real plurals ("1 pedido", "N pedidos"). When the list hits the API's default limit of 50, the line says that only the 50 most recent are shown and that filters or the export show the rest. Copy example: "Se muestran los 50 pedidos más recientes. Filtra o exporta para ver el resto."

### Filter bar (all in the URL through `nuqs`)
9. URL keys:
   - `q`: the search, debounced as in customers and production.
   - `from` / `to`: the order-date range.
   - `customer`: text.
   - `payment_method`: one of `EFECTIVO`, `TRANSFERENCIA`, `CRÉDITO`, `OTROS`.
   - `status`: one of the four production statuses, mapped to the API's `production_status`.
   - `order`: the open panel, an integer.

   Each value maps to the `GET /api/orders` parameter of the same meaning, and `q` maps to `q`. A reload or a shared link restores the filters and the open panel.
10. Use `FilterBar`. The search label and placeholder are "Buscar por N.º de pedido o placa". One *Filtros* control shows the other fields:
    - *Cliente*: an input.
    - *Fecha*: a `DateRangePicker` with presets. At least "Hoy" and "Esta semana" from `lib/dates.ts`. A "Este mes" preset may be added to `lib/dates.ts` with a unit test.
    - *Forma de pago*: a select with an "all" option.
    - *Estado*: a select with an "all" option, showing the Spanish labels.

    It starts open when the URL holds one of them. Every control is 44px tall (`h-11`). *Limpiar filtros* clears every filter, but not `order`.
11. *Exportar a Excel* is a plain link (`<a href download>`, styled as a button with a download icon) to `/api/orders/export.xlsx` with the current filters as query parameters (`from`, `to`, `customer`, `payment_method`, `production_status`, `q`). Empty values are left out.
12. A *Buscar por archivo* link goes to the Flask page `/records/search-pdf` as a full page load (a plain `<a>`, not `next/link`).

### Read-only panel
13. A `SidePanel` opens when `order` is in the URL, including on a direct load. It loads `useOrder(id)` and closing it removes `order` from the URL. It follows `customer-panel.tsx` for the states:
    - Loading: a skeleton.
    - 404: "No encontramos este pedido" with *Cerrar*.
    - Error: the message with *Reintentar*.

    Its sections:
    - **Header:** the title is "Pedido <n.º>". Below it: the date, the production state badge and, when `is_voided`, an "Anulado" badge. Then the point-of-sale fields that have a value: Solicitado por, Tipo de recibo y número, Forma de pago, Fecha de pago, Guía, Referencia del cliente (`client_order_number`), Fecha de entrega, Despachado por, Recibido por and Notas.
    - **Cliente:** name, type, document (type, number and relation), phone, email, address, neighborhood and municipality, showing only the fields that have a value. When the order has no customer, it shows one line.
    - **Placas:** one row per plate, voided ones included. Each row shows `<Plate>` (or the type when the plate has no number, and the range when there is a `plate_to`), the type, the city, the quantity and the unit price (`formatCurrency`, or "Sin tarifa" when null). It also shows the flags as text badges: "Anulada" (is_voided), "Placa anulada" (is_plate_annulled), "Reposición" (is_batch_replacement) and "Posible duplicado".
    - **Totales:** the number of plates ("N placas", real plural) and `total` (`formatCurrency`).
    - **Producción:** a vertical timeline of `events`, newest last or newest first but consistent. Each entry shows the from and to labels, the username and `formatDateTime`. When there are no events, it shows one line. With `production.view`, add a "Ver en Producción" link to `/produccion/<id>` as a full page load, which keeps parity with `record_detail.html`.
    - **Entrega** (only when `delivery` is not null):
      - When `legacy` is true, one line saying it was delivered without a signature.
      - Otherwise, *Recibió* (name and document), the delivery date and time, who delivered it, and, when `has_signature`, the signature image from `/api/production-orders/<id>/delivery/signature` with an accessible `alt`.
    - **Declaración:** each linked declaration with its status label. Labels: `pending_review` "Pendiente de revisión", `approved` "Aprobada", `rejected` "Rechazada". With `declarations.review`, it links to `/declaraciones/<id>` as a full page load; without it, it shows text only. When there are none, the section is hidden.
14. The panel has no editing. Its footer holds one *Editar pedido* link to `/records/<id>/edit` as a full page load, shown with `records.view` (the edit page's own permission).

### Command palette
15. `features/orders` registers a source with `registerCommands`:
    - `id: "orders"`, `heading: "Pedidos"`, `permission: "records.view"`.
    - `getCommands(query)` returns `[]` for a trimmed query shorter than 3 characters. Otherwise it calls `GET /api/orders` with `q` and `limit` 8.
    - Each result is `{ id, label, href: "/orders?order=<id>" }`. The label holds the N.º de pedido and the customer, for example "Pedido 4127, TRANSITOS SAS".
    - The source is non-legacy, so it opens with `router.push`.

    The registration happens in a component exported from `features/orders/index.ts`, for example `OrderCommandSource`. It renders `null`, registers in an effect and unregisters on unmount. It is mounted once in `src/app/(app)/layout.tsx` inside `AppShell`, so Ctrl+K finds orders from every Next page. Opening a result while already on `/orders` opens that panel.

### Route switch
16. Add `deploy/nginx/routes/orders.conf`, following `production.conf` and `users.conf`. It holds no `proxy_set_header`.
    - `location = /orders { proxy_pass $front; }`
    - `location = /records { absolute_redirect off; return 301 /orders$is_args$args; }`
    - `location ~ ^/records/(\d+)$ { absolute_redirect off; return 301 /orders?order=$1; }`

    Everything else under `/records/` stays on Flask: `/edit`, `/save`, `/delete` and `/search-pdf`. Add static checks for this file in `tests/test_nginx_conf.py`, in the style of the existing route checks.
17. In `frontend/next.config.ts`, add the same two redirects: `/records` to `/orders` (the query string is kept) and `/records/:id(\\d+)` to `/orders?order=:id`, permanent. This makes `next dev` and Playwright behave like production.
18. In `frontend/src/features/shell/nav.ts`, the `records` entry becomes `href: "/orders", legacy: false`. The id may stay `records`, and if it is renamed, `LANDING_ORDER` follows. Update the shell stories that still use `/records` paths.

### Flask bridges and the removals
19. Delete `app/web/templates/records.html` and `_orders_table.html` (nothing else includes it), the `GET /records` view and the old `GET /records/<int:order_id>` view. Remove their tests from `tests/web/test_records.py`: the list and search tests, and the detail tests that only exist for the old URL or its `?q=` passthrough.
20. **Edit page:** `GET /records/<int:order_id>/edit` (`records.view`) renders `record_detail.html` with the data the old view passed, minus `back_query`.
    - An unknown id redirects to `/orders`.
    - Both back links read "← Volver a Pedidos" and go to `/orders?order=<id>`.
    - `record_save` redirects to `/orders?order=<id>` on success. Its validation error re-renders the edit page with a 400, as today. A missing order redirects to `/orders`.
21. **Delete:** `record_detail.html` gets an *Eliminar pedido* button, shown only with `can('records.delete')`. It is a separate `method="post"` form to `/records/delete` with `csrf_token()` and `order_id`, outside the save form, so it doesn't nest forms. It asks for confirmation naming the order and its plate count with a real plural, for example "¿Eliminar el pedido 4127 (3 placas)?". `records_delete` keeps its delivered-order guard, which re-renders the edit page with the message, and redirects to `/orders` on success.
22. **Search by file:** a new template, for example `app/web/templates/records_search_pdf.html`, with `_nav.html`, the upload form (CSRF, `name="file"`, PDF or .xlsx) and the results table that today lives in `records.html`.
    - `GET /records/search-pdf` (`records.view`) shows the empty form.
    - `POST /records/search-pdf` keeps its parsing, its messages and its status codes, and renders the new template.
    - Each "ver pedido" link goes to `/orders?order=<id>`.
23. Re-point every remaining `url_for('records.records')` and `url_for('records.record_detail', ...)`:
    - `cash_summary.html`, `declaration_detail.html` (both links) and `ingest.html` (three links) go to the literal `/orders?order=<id>`.
    - `app/web/navigation.py` uses `("/orders", "Pedidos", "records.view", ("records.record_edit", "records.records_search_pdf_page", ...))`, with the active endpoints matching the bridge endpoints' real names. It keeps its position, so `landing_url` and `LANDING_ORDER` stay in step.
    - `app/web/app.py`'s docstring route list.

    Running `grep -rn "records.records\b\|records.record_detail" app` returns nothing.
24. Update the Flask tests that relied on the removed pages: `test_permissions.py` (use `/records/<id>/edit` or `/records/search-pdf` where a `records.view` HTML page is needed), `test_cash_summary.py` (`TestCuadreNavLink` loads another page, and the link assertion becomes `/orders?order=`), `test_declarations.py`, `test_ingest.py` and `test_records_search_pdf.py` (the links and the template).

### Tests
25. Flask tests for:
    - The edit route: it renders, an unknown id redirects to `/orders`, it needs login and `records.view`, and the back link is `/orders?order=<id>`.
    - The save redirect to `/orders?order=<id>`.
    - The delete button: shown with `records.delete`, hidden without it, carries a CSRF field, and posts to `/records/delete`. The redirect to `/orders` and the delivered guard still work.
    - `GET /records/search-pdf`: renders the form, needs `records.view`, and its result links point to `/orders?order=`.
26. Vitest for the URL-to-API mapping (filters to query params, and the export href), the command source's `getCommands` (under 3 characters gives `[]`, otherwise it maps items to `/orders?order=<id>`), and the panel's label and plural helpers.
27. Storybook stories for the orders table (loading, error, empty, filtered empty, one row, many rows, long customer name, duplicate marker), the filters (closed, open, with values) and the panel body (full order, voided, no customer, legacy delivery, signed delivery, no events, not found, error), in the style of `customers-table.stories.tsx`.
28. Add `frontend/e2e/orders.spec.ts`, which stubs `/api/auth/me` and `/api/orders**` like `production.spec.ts` (skipped behind the proxy). It covers the three acceptance flows and runs an axe scan of `/orders` with the panel open, in light and dark mode.

### Docs
29. Update the docs:
    - `docs/FRONTEND.md`: rename "Orders (`/records` today)" to "Orders (`/orders`)" and describe the built screen (URL state, columns, panel sections, the palette source, the Flask bridges and the follow-ups). Also update the "App shell" palette paragraph if needed.
    - `docs/WEB.md`: the `/records` route rows, with the removed GETs, the new `/records/<id>/edit` and `GET /records/search-pdf`, the new redirect targets, and the templates table (`records.html` out, the new template in).
    - `deploy/nginx/routes/README.md`: an `orders.conf` bullet.
    - `docs/PRODUCTION.md`: lines 65 and 85 mention `/records`.
    - `README.md`: the «Registros» line becomes «Pedidos» (`/orders`).
    - `docs/MIGRATION_PLAN.md`: phase 4 item 6 notes that the orders list is done and what remains.
    - `CLAUDE.md`: the `app/orders/` bullet notes that the `/orders` list is the Next front end and that `records.py` keeps only the edit, save, delete and search-by-file bridges.
30. The PR body has the "Review checklist" (the 6 points of `docs/FRONTEND.md`, "Mandatory review before and while building each screen", each with how it was verified). It also has the list of improvements over the issue and docs (or "none"), each with its reason, and the parity list of `records.html`, `_orders_table.html` and `GET /records`, with each removed behaviour explained. That list covers the separate "order-number matches" and "plate matches" sections, which the single `q` list replaces, and the delete button, which moved to the edit page.

## Acceptance criteria
1. **Filters live in the URL.** Run `cd frontend && npx playwright test e2e/orders.spec.ts`. On `/orders`, choosing a date range and the payment method `EFECTIVO` puts `from`, `to` and `payment_method` in the URL. The stubbed `/api/orders` receives them. After a reload the URL, the controls and the list still show those filters.
2. **Export.** In the same spec, clicking *Exportar a Excel* starts a download whose request goes to `/api/orders/export.xlsx` with the same filters, and the suggested file name ends in `.xlsx`.
3. **Old detail URL.** In the same spec, `page.goto("/records/42")` ends on `/orders?order=42`, and the side panel shows "Pedido <n.º>" for the stubbed order 42.
4. **Ctrl+K.** In the same spec, pressing Ctrl+K and typing a plate number shows a "Pedidos" group with the stubbed order. Picking it leads to `/orders?order=<id>` with that panel open.
5. **axe.** The same spec runs axe on `/orders` with the panel open, in light and dark mode, with no violations.
6. **Panel contents.** On `/orders?order=<id>` the panel shows the header, Cliente, Placas (each plate through `<Plate>`, with flag badges), Totales, Producción (the timeline) and Entrega when delivered, plus the linked declaration. There are no editable fields, and there is one *Editar pedido* link to `/records/<id>/edit`. Check the Storybook stories and the Vitest tests for the panel.
7. **No permission.** A user without `records.view` sees "Sin permiso para esta pantalla" on `/orders`, and the palette shows no "Pedidos" group. Check with a Vitest or Playwright case.
8. **nginx file.** `deploy/nginx/routes/orders.conf` exists with `location = /orders` proxied to `$front`, `location = /records` returning `301 /orders$is_args$args`, and a digits-only regex returning `301 /orders?order=$1`, each redirect with `absolute_redirect off`. `pytest tests/test_nginx_conf.py` covers it.
9. **Removed pages.** `app/web/templates/records.html` and `_orders_table.html` no longer exist. `grep -rn "records.records\b\|records.record_detail\|'records.html'\|\"records.html\"" app` finds nothing. The Flask test client gets 404 or 405 for `GET /records` and for `GET /records/<id>`.
10. **Edit page.** `GET /records/<id>/edit` renders the edit form for an existing order, with the back link `/orders?order=<id>`. With `records.delete` it shows an *Eliminar pedido* form posting to `/records/delete` with a CSRF field, and without it there is none. Saving redirects to `/orders?order=<id>`, and deleting redirects to `/orders`. A delivered order is still refused with `MSG_DELIVERED_WITH_SIGNATURE`. Covered by `tests/web/test_records.py`.
11. **Search by file.** `GET /records/search-pdf` renders the upload form for a `records.view` user. The existing `test_records_search_pdf.py` cases pass against the new template, and the result links are `/orders?order=<id>`.
12. **Re-pointed links.** `cash_summary.html`, `declaration_detail.html` and `ingest.html` render `/orders?order=<id>`, as asserted in `test_cash_summary.py`, `test_declarations.py` and `test_ingest.py`. The Flask nav shows "Pedidos" linking to `/orders`.
13. **Shell nav.** `frontend/src/features/shell/nav.ts`'s orders entry has `href: "/orders"` and `legacy: false`.
14. **Redirects in Next.** `frontend/next.config.ts` redirects `/records` and `/records/:id(\\d+)` permanently.
15. **No API change.** `openapi.json` and `frontend/src/lib/api/schema.d.ts` are unchanged, or regenerated only if the API changed, and `npm run gen:api:check` passes.
16. **Docs.** `docs/FRONTEND.md` has an "Orders (`/orders`)" section describing the screen. `docs/WEB.md`, `deploy/nginx/routes/README.md`, `README.md`, `docs/PRODUCTION.md`, `docs/MIGRATION_PLAN.md` and `CLAUDE.md` no longer describe `GET /records` as the list.
17. **PR body.** It contains the "Review checklist" section with 6 points, each with how it was verified, the improvements list (or "none") with reasons, and the parity list.

## Out of scope
- Editing or deleting inside the panel, and any `PUT`/`DELETE /api/orders`. Those are the next task, which retires the edit bridge.
- The Next "Buscar por archivo" drop zone and `POST /api/plate-lookups`. That follow-up retires the search-pdf bridge.
- Restyling or rewriting `record_detail.html` beyond the moved route, the back links and the delete form.
- Any change to `/api/orders`, its schemas or `openapi.json`. That includes offset pagination: the list uses the API's `limit`.
- The Siigo block, *Envíos a Siigo* and payments history (phase 8).
- Moving `/ingest`, `/review`, `/cuadre` or `/declaraciones` to Next, or changing their behaviour beyond re-pointing their order links.
- A Next page for `/records/<id>/edit`, or any nginx rule for `/records/<id>/edit`, `/save`, `/delete` or `/search-pdf`.
- Bulk selection or bulk actions in the table.
- Editing `factory/checks.sh` or `factory/config.json`.

## Assumptions
- **The orders source is mounted in `(app)/layout.tsx`.** A component exported from `features/orders` and mounted in the app layout registers it. A module side effect in `index.ts` would only run on pages that import the feature, and the acceptance criterion expects Ctrl+K to find orders from any page.
- **The palette search starts at 3 characters and returns at most 8 results.** One request per keystroke would otherwise query the whole table for every one-letter prefix.
- **The list shows the API's default 50 newest orders, with a line saying when the limit is reached, instead of numbered pagination.** The API has no offset (out of scope), and the Jinja list also showed only the newest 50. The export covers "all of them".
- **One list replaces the Jinja search's two sections.** The API's `q` already matches order numbers and plates in one list, so the separate "Coincidencias por número de orden / por placa" tables become a single list, recorded in the PR parity list.
- **Save redirects to the panel (`/orders?order=<id>`), not back to the edit page.** This follows intake's wording. The panel shows the saved result.
- **The Flask search-by-file page keeps its current Spanish messages verbatim, voseo included.** Intake says "same messages", and the page is a temporary bridge to be replaced by the Next drop zone.
- **The Flask nav label changes from "Registros" to "Pedidos".** This matches the Next sidebar and the glossary word "Pedido".
- **The declaration link shows only with `declarations.review`, and the "Ver en Producción" link only with `production.view`.** Those are the permissions of the Flask pages they open, so other users would get a 403.
- **The *Editar pedido* link shows with `records.view`.** That is the edit page's permission today. Saving still needs `orders.capture`, which the Flask route enforces.
- **The Next redirects in `next.config.ts` copy the nginx redirects.** Playwright runs on `next dev` without nginx, and the customers screen set the same precedent.
