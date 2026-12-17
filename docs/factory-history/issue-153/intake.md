DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: yes

## Summary
- Accepted: the Next.js `/orders` list (filter bar in the URL, search, Excel export, read-only side panel, Ctrl+K source), the nginx switch with redirects from `/records`, and removal of the Jinja list.
- The dependency #145 is merged: `GET /api/orders`, `GET /api/orders/{id}` and `GET /api/orders/export.xlsx` exist, so this is a front-end move like `/production`.
- One change from the issue: deleting `GET /records/<id>` and `records.html` as written would leave staff in production with no way to edit or delete an order, or to search by file, until the follow-up tasks land. It would also break `POST /records/search-pdf`, which renders `records.html`. The Scope keeps those three reachable through small Flask bridges.
- Rated high risk: it moves a live route in nginx, deletes Flask routes and re-points every link to an order's detail.

## Scope
Build what the issue describes, following the `/customers` and `/production` screen moves:

- **List** at `/orders` (`loading.tsx`, `error.tsx`, gated by `records.view`). It's a DataTable over `GET /api/orders` with the columns of today's `_orders_table.html` (date, N.º de pedido, customer or requester, cities, plates count) plus the API's total, payment method, production state and possible-duplicate marker. Plates are drawn with `<Plate>`. The empty state is one line.
- **Filter bar:** date range (`DateRangePicker` with presets), customer, payment method, production state, and a search box (plate or N.º de pedido, mapped to the API's `q`). Every value lives in the URL (`nuqs`), so reloading keeps the filters. *Exportar a Excel* downloads `/api/orders/export.xlsx` with the same filters.
- **Panel:** a row click sets `?order=<id>` and opens a read-only side panel with the header, customer, plates (with their voided, annulled, replacement and duplicate flags), totals, the production timeline, the delivery block (*Entrega*) and the linked declaration. Opening the URL directly opens the panel.
- **Command palette:** register a source for order numbers and plates, using the API's exact `order_number` / `plate_number` lookups or `q`. Picking a result opens that order's panel on `/orders`.
- **Bridges, kept until the edit/delete and file-search tasks replace them:**
  - **Edit page:** the Flask edit page moves from `GET /records/<id>` to `GET /records/<id>/edit` (`records.view`, same template and save flow). The panel shows an *Editar pedido* link to it, a full page load. This is a link, not editing in the panel, so the panel stays read-only. The edit page's back link and the redirects after save and delete go to `/orders?order=<id>` or `/orders`.
  - **Delete:** delete moves from the list to the Flask edit page. It gets an *Eliminar pedido* button (only with `records.delete`, confirmation, CSRF) that posts to the existing `/records/delete`, with the same delivered-order guard.
  - **Search by file:** it stays on Flask in a small page of its own (`GET` shows the upload form, `POST /records/search-pdf` shows the results, same messages). Its "ver pedido" links go to `/orders?order=<id>`. The orders filter bar links to it as *Buscar por archivo*.
- **Retire the Jinja list:** delete `records.html`, `_orders_table.html` (if nothing else uses it), `GET /records` and the old `GET /records/<id>` handler, and their `tests/web/` tests. Update every `url_for('records.records')` / `url_for('records.record_detail')`: `app/web/navigation.py` (nav entry and landing), `cash_summary.html`, `declaration_detail.html`, `ingest.html`. They point at `/orders?order=<id>`. Flip the `records` entry in `frontend/src/features/shell/nav.ts` to a Next link at `/orders` and keep `LANDING_ORDER` in step.
- **nginx:** `deploy/nginx/routes/orders.conf` sends exactly `/orders` to `$front`. It answers `/records` with a 301 to `/orders` that keeps the query string, and exactly `/records/<digits>` with a 301 to `/orders?order=<id>`, both with `absolute_redirect off`. Everything else under `/records/` (`/edit`, save, delete, search-pdf) stays on Flask. Update `deploy/nginx/routes/README.md`.
- **Tests and docs:** Vitest and Storybook for the table, filter bar and panel states. Playwright for the three acceptance flows, with an axe scan in light and dark mode. Flask tests for the moved edit route, the delete button and the file-search page. Regenerate `openapi.json` and the client only if the API changes. Update `docs/WEB.md`, `docs/FRONTEND.md` and the domain doc where they describe `/records`. The PR body has the "Review checklist" and the improvements list required by the issue.

Left out: editing and deleting inside the panel, and the Next "Buscar por archivo" drop zone (it needs `POST /api/plate-lookups`, which doesn't exist yet). Both are follow-ups that will retire the Flask bridges.

## Why
The API is complete on `main` (#145, merged), so the screen itself is the same kind of move as `/production`, which was accepted at a similar size. But `app/orders/routes/records.py` and the templates show that `GET /records/<id>` is the only way into the edit form. Delete exists only as a button in `_orders_table.html`. `records_search_pdf` renders `records.html` on every path. So deleting them exactly as written would take editing, deleting and file search away from staff in production, and would turn search-pdf into a 500. Several templates also call `url_for('records.record_detail')`, which would fail once that endpoint is gone. The bridges keep everything working with a small change and don't affect any of the issue's acceptance criteria. If you'd rather accept the temporary gap, say so on the issue before the spec is written.

## Questions
