DECISION: ACCEPT
RISK: medium
SURFACES: ui
RESCOPED: yes

## Summary

- Replace the `/portal` placeholder with the portal shell and the open pedido screen: a lines editor that saves as you go, the Excel import, *Enviar a INGSE* with payment method and confirmation, the returned-pedido banner and the empty state.
- It is built on the portal API already merged (`/api/portal/pedidos/open`, its lines, `/import`, `/submit`, `GET /api/portal/pedidos?status=returned`); no backend change is expected.
- Rescoped only in one place: the *Enviados* nav item waits for the sent pedidos screens (next task), so this shell links only *Mi pedido*.

## Scope

Build, for portal users only:

- **Portal shell** for `/portal`: the INGSE top bar with *Mi pedido*, the user menu (customer name, *Cerrar sesión*) and the theme toggle; no staff sidebar. It must work on a phone first, then tablet and desktop. Staff opening `/portal` still go to `/`, portal users opening staff routes still go to `/portal`, and a pending password change still goes first (keep the existing `homePath` / home guard behaviour and its tests).
- **Open pedido editor**: the lines of `GET /api/portal/pedidos/open`, each plate or range, plate type, quantity and city. Adding, editing and deleting a line saves at once through the line endpoints. No save button, just a quiet "Guardado" indicator. Field errors from the API go under their fields. The line's own duplicate warnings show next to it, and plates use `<Plate>`. The client state of the line being typed lives in a `PortalPedidoProvider` in `features/portal/context/`; server data stays in TanStack Query.
- **Importar Excel**: a drop zone and file picker sending `POST /api/portal/pedidos/open/import`, showing its errors (`invalid_file`, `file_too_large`, per-line `invalid_fields`, `too_many_lines`) in Spanish without losing the lines already there.
- **Enviar a INGSE**: choose the payment method, then confirm "Vas a enviar 11 placas. Después de enviarlo ya no puedes cambiarlo." with the real count and plural. On success, a toast with the P-number, and the editor is empty again. A `409 empty_pedido` or a network error shows a recoverable message.
- **Home states**: one banner per returned pedido ("El pedido P-0231 fue devuelto para corregir"), its *Ver* waiting for the sent pedidos screen (shown without a link, or left out, as the spec decides). The empty state is "Aún no tienes placas en tu pedido" with *Agregar placa*. Loading skeleton and `error.tsx` for the route.
- Tests: vitest for the components and the provider, stories for the new components with their states, and Playwright e2e for the issue's flows (add three lines, reload, send with TRANSFERENCIA, see the P-number and an empty pedido; a returned pedido shows the banner), with axe clean in light and dark on a mobile viewport. Update `docs/FRONTEND.md` ("Portal (`/portal`)") and any other doc it makes wrong.

Left out: the *Enviados* screens and the nav link to them, fixing a returned pedido (next task); staff screens for customer pedidos; any API change.

## Why

The API this screen needs is merged and documented (`app/portal/api.py`, `docs/WEB.md` "Portal endpoints"), and the front end already has the `/portal` route as a placeholder (`src/app/(account)/portal/`, `features/portal/components/portal-screen.tsx`), the `homePath` redirect, Storybook and Playwright with `@axe-core/playwright`. `docs/CUSTOMER_PORTAL.md` settles the business rules (one open pedido per user, payment method the only header field, duplicate warnings that never block), so nothing needs your decision. It is one screen, but with several flows and shared shell code, hence medium risk.
