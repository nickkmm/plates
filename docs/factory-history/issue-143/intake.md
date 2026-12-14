DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted as written: the Next.js `/production` kanban board (columns, one-click and drag advance, Undo toast, list view, filters in the URL, wall-display mode, delivery through `DeliveryPanel`), and removal of the Jinja board and its advance/undo routes.
- The dependency #142 (delivery panel, `useDeliverOrder`) is merged on `main`, and the API it needs is already there: `GET /api/production-orders` with filters, `POST .../events` and `POST .../delivery` in `app/production/api.py`.
- A few details the issue leaves implicit are spelled out below: Flask's nav and landing, the detail page's back link, and the per-permission step rules.
- Rated high risk: it changes order state, moves a live route in nginx, deletes Flask routes, and once it lands every delivery requires a signature.

## Scope
Build what the issue describes, following the existing `/customers`, `/inventory`, `/users` screen moves:

- **Board** at `/production` (`loading.tsx`, `error.tsx`, gated by `production.view`) with four columns: *Por realizar*, *En realización*, *Lista para entregar*, *Entregada*. *Entregada* shows only today's deliveries, the API's default. Each column header has a count. Cards show the N.º de pedido, the customer, plates through `<Plate>`, a delivery-date badge (red when overdue, amber when due today) and a declaration indicator.
- **Moves:** a button on the card, or a drag to the next column (`dnd-kit`, keyboard drag included), posts `advance` with `expected_status`. The card moves at once and rolls back on failure. A `409` shows the API's message and refetches. A success toast offers **Undo**, which posts `undo`. Moving from *Lista para entregar*, by button or by drag to *Entregada*, opens the existing `DeliveryPanel` and never posts `advance`. After a signed delivery the card appears in *Entregada*, and Undo there voids the delivery through the existing `undo` event.
- **Who may do what** mirrors `may_advance` / `may_undo` in `app/production/service.py`. `production.manage` makes every step forward and back. `production.deliver` only delivers from *Lista para entregar* and undoes a delivery. A user with only `production.view` sees the board read-only: no buttons, no dragging, no Undo. The API still enforces all of this.
- **State:** filters (customer, delivery date) and the view (board or list) live in the URL. The filters-panel, selection and drag state live in `ProductionBoardProvider` in `features/production/context/`. Server data stays in TanStack Query. The board refetches on window focus and every 30 seconds.
- **List view** (DataTable) for searching. **Wall-display mode:** bigger type, no sidebar, auto refresh.
- **Card click** goes to the Flask detail page `/produccion/<id>` (a full page load).
- **Retire the Jinja board:**
  - Delete `production.html`, `GET /produccion`, `POST /produccion/<id>/advance` and `/undo`, and their `tests/web/` tests.
  - Keep `/produccion/<id>` and its two declaration-photo routes on Flask, with their tests. Remove the state buttons from `production_detail.html` so it is read-only, and point its back link to `/production`.
  - Update everything that still points at the deleted endpoint or URL: `app/web/navigation.py` (`production.production` in the nav and in `landing_url`), `nav.ts` (flip to a Next link at `/production` and keep `LANDING_ORDER` in step), and the shell/login tests that expect `/produccion`.
- **nginx:** `deploy/nginx/routes/production.conf` sends exactly `/production` to `$front` and answers exactly `/produccion` with a 301 to `/production`. `/produccion/<id>` and everything under it stays on Flask. Update `deploy/nginx/routes/README.md`.
- **Tests and docs:** Vitest (including the 30-second refetch with fake timers), Storybook stories for the card and columns, and Playwright e2e for the critical flow (advance by button and by drag, Undo, deliver with a drawn signature, undo the delivery) with an axe scan in light and dark mode. Regenerate `openapi.json` and the typed client only if the API changes. Update `docs/PRODUCTION.md` (the routes table), `docs/FRONTEND.md` and `docs/WEB.md` where they describe the board, plus the `docs/DATABASE.md` note saying the Jinja advance is unsigned.

Left out: the order detail panel (the next task). `/produccion/<id>` stays the Flask page for now.

## Why
The API this screen needs is complete. `app/production/api.py` already lists, filters, advances, undoes and delivers, with `409 signature_required` on an unsigned delivery. `frontend/src/features/production/` already has `DeliveryPanel` and `useDeliverOrder` from #142, so this is the same kind of screen move as the earlier ones on `main`. Deleting `GET /produccion` breaks `app/web/navigation.py` (endpoint `production.production`) and the `url_for` back link in `production_detail.html`, so those are part of the scope, not follow-ups.
