DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: yes

## Summary
- Accepted: the one-screen point of sale at `/orders/new` in Next, with a customer combobox, plate lines editor, sticky summary, early duplicate warnings, local draft and shortcuts.
- `POST /api/orders` and the customer, price and exact order/plate lookups it needs are on `main`, and the point-of-sale role may call them.
- Two additions to match today's form: the *Placa anulada* line type, which the issue's list omits, and city suggestions, which no API offers yet.
- The live menu and "Nuevo pedido" command keep opening `/ingest`, because nginx won't send `/orders/new` to Next until the next task.
- Rated high risk: the screen creates and replaces orders, plates and prices, and keeps customer data in the browser.

## Scope
Build the screen the issue describes, for users with `orders.capture`, with the same business rules as `/ingest`.

- **Header:** every field in the issue. Date defaults to today in Bogotá and can't be in the future. Payment method is required.
- **Customer:** search existing customers or create one inline; the customer is saved with the order. Document type and number are required. Keep the per-type rules: *Propietario/Poseedor* only for `CLIENTE`; address, neighborhood and municipality only for `GESTOR` and `CLIENTE`. Values an existing customer already has are shown locked, since an order never overwrites them; missing ones can be filled in.
- **Plate lines:** all six of today's types: *Placa*, *Rango*, *Reposición*, *Pedido anulado*, *Placa anulada* and *Muestra*. Keep today's rules for which plate fields apply. City is required except on *Pedido anulado*; it stays blank for `CARRO PARTICULAR` and `CARRO PÚBLICO`, and defaults to an editable `COLOMBIA` for other types. Price is prefilled from the tariff and editable. At least one line always remains.
- **City suggestions:** the field accepts free text and suggests cities already in use, as today. This needs one small read-only API for `orders.capture`, with its tests, contract and docs. No other backend change is expected.
- **Warnings while typing:** existing order number or plate, with a link to the order. Also flag a plate repeated within the same order. Links must work whether or not the new orders list (#153) has merged; `/records/<id>` does. Users without `records.view` see the text without a link.
- **Saving:** the dialogs in the issue. *Reemplazar* says which orders and how many plates are permanently deleted. An order can hit the number conflict and then the plate conflict, so the first confirmation must carry over. An order already delivered with a signature can't be replaced: show the API's message. Any failure keeps everything typed, and a double click or repeated `Ctrl+Enter` must not save twice.
- **Draft:** survives a reload. It is cleared on success and by *Descartar borrador*. Because it holds personal data on possibly shared computers, it belongs to the signed-in user, is never shown to another user, and is removed on logout. A confirmation to duplicate or replace is never stored in it.
- **Shortcuts:** `Ctrl+Enter`, `Alt+N` and `/` (ignored while typing in a field), shown with `KeyboardHint`.
- **Navigation:** `/orders/new` works when opened directly on the Next server. The existing "Nuevo pedido" command and the menu stay on `/ingest`; the next task switches them along with nginx.
- **Tests and review:** everything in the issue's acceptance criteria and mandatory review.

Left out: file and declaration prefill, routing or retiring `/ingest`, the Siigo changes, and editing existing orders.

Coordination: #153 (PR #255, waiting for review) also creates `features/orders/`. Merging it first avoids conflicts; whichever lands second should reuse the other's query keys and hooks instead of duplicating them.

## Why
This is a large screen, but its parts only make sense together, and `app/orders/api.py` already runs the same save flow as `/ingest`, so the work is almost all front end. `app/web/templates/ingest.html` and `app/orders/service.py` settle the business rules, so no question blocks it. They also show the *Placa anulada* type and the city suggestions that the issue's parity requirement calls for.

## Questions
None.
