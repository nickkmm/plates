DECISION: ACCEPT
RISK: medium
SURFACES: ui
RESCOPED: no

## Summary
- Accepted as written: a reusable `DeliveryPanel` and a `useDeliverOrder` hook in a new `features/production` folder of the Next.js front end.
- Everything it needs is already on `main`: `POST /api/production-orders/{id}/delivery` (#140), `<SignaturePad>` (#141), `<Plate>`, `sonner`, Storybook.
- One gap: the order's `received_by` (used to prefill the name) is stored in the database but not returned by the production order API yet. Adding it there is a small, read-only addition this PR may make.
- Wiring the panel into the board, the order panel and the point of sale is still left to their own tasks.

## Scope
Build, in `frontend/src/features/production/` (a new feature folder, exported through its `index.ts`):

- **`DeliveryPanel`** (side panel, tablet-first) for one order, which must be in status ready. It shows:
  - the order number, the customer, and the plates rendered with `<Plate>`
  - *Nombre de quien recibe* (required), prefilled from the order's `received_by` when it has one
  - *Documento* (optional)
  - `<SignaturePad>`
  - *Confirmar entrega*, disabled until there is a non-blank name and a signature.

  Field errors from a `400` appear under their field (`received_by_name`, `received_by_document`, `signature`). A `409` shows "Este pedido ya no está listo para entregar." in the panel's top banner, with the order's current status from the response, and refetches the order. Other failures get a short Spanish banner that says what to do next.
- **`useDeliverOrder`** posts the multipart body (`received_by_name`, `received_by_document`, `signature` as a PNG, `expected_status`). On success it invalidates the production queries and the order queries and shows the toast "Pedido <n.º> entregado" with *Deshacer*. *Deshacer* sends the existing undo event (`POST .../events`, `type: "undo"`, `expected_status` delivered), which voids the delivery, and invalidates the same queries.
- The production query-key factory and the order detail query hook the panel needs. Keep the panel's client state (name, document, signature present) in local state or a small feature Context, with no prop drilling.
- **Prefill**: `ProductionOrderOut` does not return `production_orders.received_by` today. Adding it as a nullable read-only field is in scope, including regenerating `openapi.json` and the typed client and updating the API doc. If that turns out not to fit, the panel can take the initial name as an optional prop instead.
- Storybook stories for the empty, filled, submitting and error states in light and dark mode, with mocked data. Vitest tests for the disabled/enabled rule and for the `409` banner plus refetch.

Left out: mounting the panel on the board, the order panel or the point of sale (their own tasks); the *Entrega* view of an already-delivered order; any change to the delivery API's rules.

## Why
The backend contract is already in place: `app/production/api.py` has `create_production_delivery` (multipart, `201`/`400` field errors/`409` `StatusConflictResponse` with `current_status`), and the undo event voids the delivery as `docs/MIGRATION_PLAN.md`, "Delivery signature", describes. `frontend/src/components/signature-pad.tsx` and `plate.tsx` exist, so this is a contained front-end slice. Risk is medium rather than low because it is the shared component that closes orders, it introduces the production feature's query keys, and it may make a small change to the API contract.
