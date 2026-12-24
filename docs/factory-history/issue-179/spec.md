# Sent pedidos: list, tracking and fixing a returned one

> Issue #179: Build the portal history, tracking and returned pedido editing

## Summary

Two portal screens over the API that already exists: `/portal/sent` (the customer's sent pedidos, searchable by plate) and `/portal/sent/[id]` (one pedido: progress, lines, delivery). While a pedido is *Devuelto para corregir*, its page is also where it is fixed and sent again, with the editor of the open pedido.

## Context

- Feature: `frontend/src/features/portal/` (`api/`, `components/`, `context/portal-pedido-context.tsx`, `hooks/use-unsaved-edit-guard.ts`, `schemas.ts`). Routes: `frontend/src/app/(portal)/`; the shell (`PortalShell`, `PortalNav`) wraps all of them.
- API, no change needed: `app/portal/api.py`: `GET /api/portal/pedidos` (`?plate=` matches a whole plate, either end of a range), `GET|PATCH /api/portal/pedidos/{id}`, `POST .../lines`, `PATCH|DELETE .../lines/{line_id}`, `POST .../submit`. 409 `pedido_not_editable` once it is not returned, 409 `empty_pedido` without lines. States: `app/portal/service.py`, `CUSTOMER_STATE_LABELS`.
- The line editor (`NewLineForm`, `PedidoPanel`, `LineRow`, `EditLineForm`) calls mutations tied to `/pedidos/open` (`api/use-line-mutations.ts`); `SubmitDialog` mixes the payment dialog with the open pedido's submit.
- Patterns to reuse: `StatusBadge` (sign plus plain text, never a pill), `EmptyState`, `FormBanner`, `SkeletonBlock`, `Plate`, `src/lib/format.ts`, `nuqs` as in the other `url-state.ts` files, `retryUnlessClientError`. `features/production` can't be imported from here (`eslint-plugin-boundaries`).
- Design references (structure only, never their style):
  - [Order History](https://21st.dev/@kavikatiyar/components/order-history): vertical steps, a date under each, the coming ones muted.
  - [Delivery progress](https://21st.dev/@ibrandify/components/delivery-progress): done, current and pending steps told apart by shape, with the detail under the current one.
  - [Order Tracking](https://21st.dev/@emiralbayrak038/components/order-tracking): number and state in the header, then the steps.
  - [Invoice History Table](https://21st.dev/@ziegfiroyt/components/settings64): a quiet list, number and date together, state at the side.

## Requirements

1. **Nav.** `PortalNav` has *Mi pedido* and *Enviados* (`/portal/sent`). *Enviados* is current on the list and on a detail; *Mi pedido* only on `/portal`.
2. **List**, page pattern **List / Index**, `/portal/sent`: heading *Enviados*; one row per pedido in the API's order with number, date sent and the state (`StatusBadge` with the API's `label` and a tone per `code`). The whole row is one link to the detail, with a visible resting affordance.
3. **Search.** A labelled *Placa* field searched with Enter or *Buscar*, because the API matches whole plates only. The plate lives in the URL (`?plate=`) and goes to the API; back and forward and a reload keep it. No match: "Ningún pedido tiene la placa ABC123." with *Ver todos los pedidos*. A refused filter shows the API's message.
4. **Empty.** Nothing sent and no search: "Aún no has enviado pedidos." with a link to *Mi pedido*.
5. **Fresh data.** List and detail refetch when the window regains focus.
6. **Detail**, page pattern **Detail / Record**, `/portal/sent/[id]`: a way back to *Enviados*, the number as heading, the state, date sent, *Forma de pago*, the order number once there is one, the plate total, and every line with `<Plate>` (both ends of a range), type, quantity and city.
7. **Progress.** An ordered list *Por revisar*, *Recibido*, *En producción*, *Listo*, *Entregado*; the current step has `aria-current="step"` and done, current and pending differ by more than color. While returned, the first step reads *Devuelto para corregir*. *Entregado* shows "Recibió <name>" and the date when the API gives them, and neither when it doesn't.
8. **Not found.** A 404, or an id that isn't a number, shows "No encontramos este pedido." with the way back. Other load errors show a message with *Reintentar*.
9. **Returned pedido.** The detail shows INGSE's note in a banner, keeping its line breaks, and the same editor components as the open pedido, writing to `/api/portal/pedidos/{id}/lines`. No Excel import. The duplicate warnings show as in the open pedido.
10. **Resend.** *Reenviar a INGSE* opens the payment dialog with the stored method chosen; confirming sends the `PATCH` only if the method changed, then `/submit`. On success: toast "Reenviamos tu pedido P-0231", focus to the main area, and the page shows *Por revisar* without the editor. With an unsaved line edit it behaves like *Enviar a INGSE*. Without lines there is no resend button.
11. **Someone else got there first.** The customer's users share returned pedidos. A `pedido_not_editable` on any write tells the user with the API's message, which stays visible after the editor goes, and reloads the pedido. A line a colleague deleted meanwhile never leaves the page blocked by its unsaved edit.
12. **Editor shared, not copied.** The editor components serve both pedidos; which one they write to comes from `PortalPedidoProvider`, not from props through every level. The open pedido screen behaves as today.
13. **Banner on *Mi pedido*.** Each returned banner links to its pedido.
14. **Route files.** Both routes have `loading.tsx` (skeleton) and `error.tsx`.
15. **Docs.** `docs/FRONTEND.md` ("Portal", and the route tree) and the status paragraph of `docs/CUSTOMER_PORTAL.md` describe what exists. No new Markdown file.
16. Project rules: no code comments, no `useEffect`, no prop drilling, components under about 150 lines, only tokens, copy in "tú".

## Acceptance criteria

1. e2e: a returned pedido gets a line edited, is resent, and shows *Por revisar* with the same number.
2. e2e: a delivered pedido shows *Entregado* and the recipient's name; vitest: without a name, no "Recibió".
3. e2e: searching a plate lists the pedido that has it, and the URL holds the plate; vitest: no match, and clearing the search.
4. vitest: the empty list, with its link to `/portal`.
5. vitest: each of the six state codes shows its label and marks the right step.
6. vitest: a 404 shows "No encontramos este pedido."; another error shows *Reintentar*.
7. vitest: resending without changing the method sends no `PATCH`; changing it sends `PATCH` and then `submit`.
8. vitest: `pedido_not_editable` on saving a line shows the message and the editor goes once the pedido reloads.
9. vitest: the nav marks *Enviados* on `/portal/sent/12`, and a returned banner links to its pedido.
10. The existing `test/portal-pedido.test.tsx` and `e2e/portal-pedido.spec.ts` still pass.
11. e2e: axe clean on the list and on a returned detail at 375 px, light and dark.
12. Each new component has a story with its states.

## Out of scope

- Notifications; importing an Excel into a returned pedido; any API or schema change; the staff screens (#180); finding a plate inside a range.

## Assumptions

- Search runs on submit, not per key: a partial plate never matches in the API, so searching while typing would only flash "no results".
- The payment method of a returned pedido is changed in the resend dialog, where the open pedido asks for it too: one place, one decision.
- Steps carry only the dates the API returns (sent and delivered).
- The list isn't paged: the API returns every sent pedido.
