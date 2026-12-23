DECISION: ACCEPT
RISK: medium
SURFACES: ui
RESCOPED: no

## Summary

- Build `/portal/sent` (every sent pedido of the customer, with its state and a search by plate) and `/portal/sent/[id]` (lines, payment method, progress and delivery), plus fixing and resending a returned pedido.
- The API is already merged (`GET /api/portal/pedidos`, `GET|PATCH /api/portal/pedidos/{id}`, its lines and `/submit`), so no backend change is expected.
- The shell gains the *Enviados* link and the returned-pedido banner on *Mi pedido* gets its link to the detail, both left waiting for this task by #178.

## Scope

Build, for portal users only:

- **Enviados list** (`/portal/sent`): every sent pedido of the customer with its number, date sent and state, using the state's label from the API (*Por revisar*, *Recibido · pedido 4123*, *En producción*, *Listo*, *Entregado*, *Devuelto para corregir*). Search by plate, kept in the URL and answered by the API. The list refreshes when the window regains focus. With nothing sent: "Aún no has enviado pedidos" and the way back to *Mi pedido*. A search with no match has its own message and a way to clear it.
- **Detail** (`/portal/sent/[id]`): number, state, lines with `<Plate>`, payment method, and a progress timeline of the states. A delivered pedido shows who received it and the date when the API gives them. An unknown pedido, or another customer's, shows a not-found message with the way back.
- **Fixing a returned pedido**, in the same detail: INGSE's note in a banner, the same line editor as the open pedido (add, edit, delete), the payment method, and *Reenviar a INGSE* with a confirmation. It goes back to *Por revisar* with the same number. If someone else of the customer already resent it (409 `pedido_not_editable`), the screen says so and shows the current state.
- **Links**: *Enviados* in the portal nav; the returned banner on *Mi pedido* opens the pedido.
- Loading and error states for both routes, stories, vitest, and Playwright for the issue's three flows, with axe clean in light and dark at phone width. Update the docs it makes wrong.

Left out: notifications; importing an Excel into a returned pedido (the API only imports into the open one); any API change; the staff screens (#180).

## Why

`app/portal/api.py` already serves the list, the detail and every write on a returned pedido, and `docs/CUSTOMER_PORTAL.md` ("History and tracking") settles the rules, so nothing needs your decision. The editor exists in `frontend/src/features/portal/components/` but its context is tied to the open pedido, so it has to work for both: shared code, hence medium risk.
