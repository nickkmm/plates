DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: no

## Summary
- Accepted as written: `PUT` and `DELETE /api/orders/{id}`, with the rules moved into `update_order` and `delete_order` in the orders service.
- The dependency (#146) is merged, and the edit and delete rules already exist in the Jinja routes, so no business decision is missing.
- Rated high risk because it edits and permanently deletes orders, with their plates, prices and inventory.
- One gap to close: today's save doesn't check that a submitted plate id belongs to the order being edited. The API must refuse such an id.

## Scope
**Service.** `update_order` and `delete_order` become the single entry points for editing and deleting an order. The Jinja `/records/<id>/save` and `/records/delete` call them, keep no validation of their own, and behave as today for staff (same redirects and error page).

**`PUT /api/orders/{id}`** (permission `orders.capture`) saves the full order in one transaction and returns it.
- Header rules stay as today: no digits in "Solicitado por", no future date, and payment method optional (older orders have none). A changed "Solicitado por" re-points the order to that customer and never rewrites the customer's own data.
- Lines with an id are updated, lines without an id are added, and existing plates missing from the request are deleted. Removing every plate keeps the order. "Anulada" applies to the whole order; "placa anulada" is per plate.
- An existing plate keeps its price unless its plate type changes, in which case it takes the current tariff. A price sent for an existing plate never overwrites the stored one. A new line keeps the price sent, or takes the current tariff if blank.
- Possible-duplicate flags, ownership-card links and the inventory recalculation work as today.
- A reposición batch (one row, quantity N) can become N single rows in one save, with a test. Prices follow the rules above; no new pricing rule is added.
- Invalid data answers `400` with `fields` and saves nothing. A plate id that doesn't belong to the order is refused and changes nothing, through both the API and the Jinja form. An unknown order answers `404`.

**`DELETE /api/orders/{id}`** (permission `records.delete`) answers `204`, or `404` for an unknown order.
- An order with a signed delivery, active or voided, answers `409` `order_delivered` and is kept.
- Otherwise it works as today: its plates and production history are deleted, a linked declaration is kept but unlinked, and inventory is recalculated. The contract documents this.

**Also included.** The shared API conventions, the regenerated `openapi.json` and typed client, the affected docs, and the tests in the acceptance criteria.

**Left out.** Siigo locks (phase 8), any new or changed screen, schema migrations, and new rules on which orders can be edited (delivered orders stay editable, as today).

## Why
The rules to port are in `app/orders/routes/records.py`, `app/orders/repository/plates.py` (price re-snapshot) and the migrations' foreign keys (what a delete removes or keeps). `app/orders/service.py` and `app/orders/api.py` already have the matching pattern from #146, so this fits in one pull request. `update_plate_full` updates by plate id alone, which is why the ownership check is part of the scope.
