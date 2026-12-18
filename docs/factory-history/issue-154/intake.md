DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted as asked: the /orders side panel gets *Editar*, *Entregar* and *Eliminar pedido*, and the Flask edit page goes away.
- Both dependencies have landed: the read-only panel (#153) and the `DeliveryPanel` from production (#147) are on `main`.
- `PUT` and `DELETE /api/orders/{id}` already exist and share `update_order` and `delete_order` with the Flask routes, so no backend rules change.
- Risk is high because this edits and deletes money and inventory data and removes three Flask routes.

## Scope
Build in the order panel of the Next.js `/orders` screen (`/orders?order=<id>`):

- **Editar** (needs `orders.capture`): the panel turns into a form (React Hook Form + Zod) with every field that `record_detail.html` edits today.
  - Header fields: fecha (no later than today), N.º de pedido, solicitado por (with suggestions), orden anulada (one switch for the whole order), tipo y N.º de comprobante, forma de pago, guía, referencia del cliente, fecha de entrega, fecha de pago, responsable de despacho, quien recibe, observaciones.
  - Plate rows: tipo, placa, hasta, ciudad (with suggestions), cantidad, motivo, marca, placa anulada.
  - Adding a plate: a new row takes the current tariff as its value, and that value can be edited before saving. A saved plate's value is shown but cannot be edited (it changes only when its type changes, as today).
  - Removing a plate: a saved plate asks for confirmation first, and a row that was never saved is removed without asking.
  - The reposición batch recovery: one row with quantity N becomes N single rows.
  - Saving sends `PUT /api/orders/{id}`. A field error shows under its field, a 409 or other failure shows in one top banner, and success shows a toast and refreshes the panel and the list. *Cancelar* drops the edits.
- **Entregar** (only on a ready order, with `production.deliver`): opens the existing production `DeliveryPanel`. After delivery, the panel shows the Entrega block with the signature.
- **Eliminar pedido** (needs `records.delete`): a `ConfirmDialog` with the real number and plural, for example "Se eliminará el pedido 4127 con sus 3 placas." / "con su placa". Confirming sends `DELETE`, shows a toast, closes the panel and refreshes the list. The 409 "already delivered with a signature" message is shown in the dialog or banner.
- Every action is hidden when the user lacks its permission. The API still enforces the permission.
- Remove `GET /records/<id>/edit`, `POST /records/<id>/save` and `POST /records/delete`, `record_detail.html`, the *Editar pedido* link to them, their navigation and nginx entries and their web tests. Move any test that still covers a rule there onto the API. Update the docs that describe these routes (`docs/WEB.md`, `docs/FRONTEND.md`, `docs/MIGRATION_PLAN.md`, `README.md`, `CLAUDE.md`).
- Playwright covers the three acceptance flows (edit payment method and plate type, delete with confirmation, deliver). The PR includes the "Review checklist" and the list of improvements.

Left out:
- The Siigo block (the issue lists it as out of scope).
- `/records/search-pdf`, which stays as a Flask bridge.
- `_orders_table.html`, which no longer exists, so there is nothing to delete.

## Why
The request is one well-defined slice of the planned migration, and everything it builds on is in place. The panel is in `frontend/src/features/orders/components/order-panel.tsx`, which still links to `/records/<id>/edit`. `DeliveryPanel` is exported from `frontend/src/features/production/index.ts`. `app/orders/api.py` already has `update_order` and `delete_order`, the same service flow that `app/orders/routes/records.py` uses. Parity is clear from `app/web/templates/record_detail.html`, so no business decision is open.
