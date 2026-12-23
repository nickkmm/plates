DECISION: ACCEPT
RISK: medium
SURFACES: ui, security
RESCOPED: yes

## Summary

- Build the staff inbox *Pedidos de clientes* (`/customer-pedidos`), with *Devolver para corregir* and *Crear pedido*, which opens the point of sale already filled in; saving that order attends the pedido.
- Add its count to the sidebar and to *Inicio*, only for users with `customer_pedidos.review`.
- The review API and the prefill API are already merged; the only backend work is the *Inicio* count and activity.
- One change from the issue: the customer's half of the full-flow test is checked through the portal API, because the *Enviados* screens (PR #298) aren't merged yet.

## Scope

- **Inbox** `/customer-pedidos`, laid out like *Declaraciones*: tabs *Por atender*, *Devueltos* and *Atendidos* with their counts, the list, and the open pedido beside it (alone on a phone). The tab and the open pedido live in the URL. It refreshes every 30 seconds and when the window regains focus. Users without `customer_pedidos.review` see the no-permission state and no sidebar entry.
- **Detail**: customer and document, P-number, payment method, the lines with their plates, the format warnings and the other orders that already hold a plate (linked when the user may open orders), the estimated value in COP, saying when some line has no tariff, and who sent, returned and attended it.
- **Devolver para corregir**: a dialog that requires what to fix, with the API's errors under the field. If someone already returned or attended it, the message says so and the pedido reloads.
- **Crear pedido**: opens `/orders/new?customer_pedido_id=<id>`, only for users who may also capture orders. The point of sale loads the draft the way it does for a declaration (asking before replacing what was typed), names the customer's pedido in a banner, sends its id on save, and explains a pedido that was returned or attended meanwhile.
- **Sidebar**: *Pedidos de clientes* under *Ventas*, with the count of *Por atender*.
- **Inicio**: "Pedidos de clientes por atender" in *Requiere atención*, and the pedidos customers send in *Actividad reciente*, both only with `customer_pedidos.review`.
- **Word on screen**: "Pedido de cliente". The issue asks for *Solicitud* only if the glossary is confirmed, and `docs/FRONTEND.md` still says "to confirm".
- **Tests**: API tests for *Inicio*, vitest, and Playwright with the API stubbed. The full flow (send, create the order, deliver with signature) is one Playwright test against the real stack, reading what the customer sees from the portal API.

Left out: the customer's screens in that test, until PR #298 is merged; Siigo; splitting a pedido into several orders; any change to prices, permissions or the schema.

## Why

`app/portal/staff_api.py` already serves the tabs, the detail, the checks and the return, and `POST /api/order-drafts` and `POST /api/orders` already accept `customer_pedido_id`, so no business rule is open. `features/declarations` is the pattern to follow and `features/orders/hooks/use-prefill.ts` is where the second source goes. The risk is medium because it changes the point of sale's save, which staff use all day.
