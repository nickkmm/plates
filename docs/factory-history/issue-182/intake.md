DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted as written: a gapless counter, the cutover command, and number assignment on save, all behind `SIIGO_TRANSFERS_ENABLED` (off by default).
- With the flag off nothing changes, so the merge doesn't alter production. With it on and no counter row, saving an order answers `409` "Falta configurar el último número de NT".
- The risk is in the save transaction: concurrent saves must not repeat or skip a number, and a rolled-back save must give it back.
- No business question blocks it; the open questions in `docs/SIIGO_INTEGRATION.md` §12 belong to later tasks.

## Scope
Build:
- The `order_number_counter` table (one row at most), created empty by a new migration.
- With the flag on, `POST /api/orders` ignores any typed number and assigns the next one inside the save transaction, right before the order is inserted. One order per request. The response carries the order id and the assigned number.
- With the flag on, these are rejected with a Spanish message and consume no number: `ALISTAMIENTO` lines, and `replace=true`.
- With the flag on, the order-number collision check, its confirmation and the draft's order-number check don't run. The plate-number duplicate checks stay exactly as they are.
- The declaration and the customer pedido stay linked by order id.
- The body of `POST /api/orders` no longer requires the number in the contract; with the flag off a missing number is still rejected as today.
- The API tells the front end whether numbers are assigned on save. With the flag on, the point of sale shows N.º de pedido as read-only "Se asigna al guardar", shows a number read from a file as "Número en el documento: …", hides *Reemplazar*, and names the assigned number in the success toast.
- `python -m app.siigo.cutover --last-number N` (creates the row; refuses a second run, or an N below the highest number in plates, reading values like `NT 895`) and `--advance-to N` (only forward, only with the flag off).
- The tests the issue lists, including two real concurrent connections, and the docs this makes wrong.

Left out: any call to Siigo, `siigo_transfers`, transfer state on screens, and the rules on editing, renumbering or deleting saved orders (§5.7, later tasks). The cutover isn't run on any environment and the flag isn't turned on.

## Why
`create_order` in `app/orders/service.py` already inserts exactly one order per call, runs in the caller's transaction and links the declaration and the pedido by id, so the number can be assigned there without touching `process_rows` or the historic import. `app/siigo/config.py` already has `transfers_enabled()`, and #181 is merged. It is rated high because it adds a migration and depends on row locking in the main save path.
