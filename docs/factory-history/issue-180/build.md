STATUS: READY

# Build: Staff inbox for customer pedidos, and the point-of-sale prefill

## Summary
`/customer-pedidos` (split pane), the point-of-sale prefill from a customer pedido, the sidebar entry with its count, and the *Inicio* attention item and activity.

## Design plan
- **Pattern:** 8, Split Pane, the same as `/declarations`, so staff already know it.
- **Colour and type:** only the existing tokens. Yellow is kept for *Crear pedido*, the selected row and the plates.
- **The one thing to remember:** the lines read like a till receipt. Each plate is drawn as a plate, with its value on the right, its warnings under it, and the estimated total closing the list.
- **Changed after review of the plan:** no cards inside cards and no table for the lines, because a table scrolls sideways at 375 px.

## Changes
- `app/orders/customer_pedidos.py`, `app/portal/{repository,staff_service}.py`: `waiting`, the count and the newest pedidos waiting, in one query through the existing gateway.
- `app/dashboard/service.py`: attention item and activity, only with `customer_pedidos.review`.
- `frontend/src/features/customer-pedidos/` and `src/app/(app)/customer-pedidos/`: the screen.
- `frontend/src/features/orders/`: `draft-links.ts` and one prefill path for both sources.
- `features/shell/`, `features/dashboard/`: entry, count, landing order, words, icon, permission.
- Docs: `FRONTEND.md`, `WEB.md`, `DOMAINS.md`, `CUSTOMER_PORTAL.md`, `frontend/README.md`.

## Improvements
- **Times are right everywhere.** The API sends stored times without an offset, and the browser read them as local time, 5 hours late in Colombia. `lib/format.ts` now reads them as UTC. This also corrects the times already shown in *Declaraciones*, *Producción*, *Pedidos*, *Precios*, *Inventario*, *Usuarios* and portal access.
- **One path for both prefill sources.** What differs between a declaration and a customer pedido (error code, texts, query key, id sent) is one table, `draft-links.ts`, instead of a second copy of the prefill code.
- **One query for *Inicio*.** The count and the newest waiting pedidos come from a single statement. It is still one more than before, so the limit in `TestQueryCount` goes from 20 to 21.
- **The focus is never lost.** After a return the button that opened the dialog is gone, so the focus goes to the pedido's heading; on a phone, opening and closing a pedido moves it to the pane that is showing.
- ***Reemplazar* is not offered** for an order that comes from a customer pedido, because the API refuses it.
- **"Pedido de cliente", not *Solicitud*:** the issue's fallback while the glossary is unconfirmed. The glossary row in `docs/FRONTEND.md` now says so.

## Acceptance criteria
1. [x] Dashboard API: `tests/api/test_dashboard_api.py`.
2. [x] *Inicio* words, count and link: `dashboard.test.tsx`, `e2e/dashboard.spec.ts`.
3. [x] Tabs, counts and reload: `e2e/customer-pedidos.spec.ts`.
4. [x] Line checks, links by permission, total and missing tariff: `customer-pedidos.test.tsx`.
5. [x] Return: blank note sends nothing, exact body, *Devuelto*, focus on the heading: `e2e/customer-pedidos.spec.ts`.
6. [x] `409` on return: `customer-pedidos.test.tsx`.
7. [x] *Crear pedido* only with `orders.capture` on *Por atender*: `customer-pedidos.test.tsx`.
8. [x] Prefill, banner, URL and save body: `orders-prefill.test.tsx`.
9. [x] `customer_pedido_unusable` on load and save: `orders-prefill.test.tsx`.
10. [x] The `?declaration_id=` tests pass in Vitest and in `e2e/orders-new.spec.ts`. In Vitest only the renamed action `unlinkSource` changed.
11. [x] Sidebar count, and no request without the permission: `shell.test.tsx`, `shell-nav.test.ts`, `e2e/shell.spec.ts`.
12. [x] `axe` on list, pedido and dialog at 375 px, light and dark: `e2e/customer-pedidos.spec.ts`.
13. [x] Real stack: `e2e/customer-pedido-stack.spec.ts`, 1 passed. Flask from this worktree (port 5972) and `next dev` (5970) behind a small local proxy (5971), on the database `plates_test_87_e2e`, dropped afterwards. The banner in the portal says the pedido was returned but has no note (#298 adds it), so the note is read from the portal API.
14. [ ] Partly: every component that renders props has a story. `CustomerPedidosScreen`, `CustomerPedidosView` and `PedidoPane` fetch and have none, the same as their counterparts in `features/declarations`.

## Validation
- `gate --quick` on the dashboard, customer pedido and import boundary tests: PASS, 68 passed.
- `npm run typecheck`, `lint`, `gen:api:check`: exit 0.
- Vitest: 120 passed (this screen, prefill, shell, dashboard) and 162 passed (orders, plate lookup, ready orders, boundaries, declarations).
- Playwright, API stubbed: 57 passed (customer-pedidos, dashboard, orders-new, shell); after the last edits, customer-pedidos and shell again, 17 passed.
- `check_new_comments.py origin/main`: no new comments.
- Round 2: typecheck and lint exit 0; Vitest with `TZ=America/Bogota` on format, this screen, prefill and every feature that formats times, 469 passed; Playwright customer-pedidos, 6 passed. The real-stack test was not rerun.
- Not run: the whole suite, `checks.sh`, `npm run build` (CI runs them) and Storybook.

# UX audit
Scope: `/customer-pedidos` and its dialog; the point-of-sale banner and the *Inicio* and sidebar entries (code only).
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1. pass: no banned pattern. 2. pass: the return is one field with a short task, in a dialog like the declarations' rejection. 3. n/a: no rename. 4. n/a: nothing is deleted; the return names the pedido. 5. pass. 6. pass: validates on blur, clears on edit. 7. pass: no new motion. 8. pass: Pattern 8. 9. pass: `scrollWidth` checked at 375 and 1280. 10. pass, from screenshots.

## Visual
Screenshots at 375 and 1280, light, and 1280 dark, of the list, the open pedido and the dialog. The canvas dominates, the panels are bordered, and yellow is only on the action, the selection and the plates.

## Domain skills
- pass: anti-slop, colour-palette, typography, spacing, viewports, surfaces, forms, labels, keyboard, verbs, errors, loaders.
- pass with a note: empty-states. The messages have no action because pedidos come from customers.
- n/a: icon-buttons (none added), motion, transitions and reduced-motion (no new motion), defaults (a short note, not kept as a draft).

## Fixes applied
- The tabs are narrower on a phone: the *Atendidos* count was cut off at 375 px.
- On a phone, opening a pedido moves the focus to it, since the list is hidden.

## Unproven
- Screenshots of the returned and attended states, and of the point-of-sale banner.

## Log
### Round 1
Built the whole spec. Found while testing: *Inicio* ran 21 queries against a limit of 20 in `TestQueryCount`. Each source costs one query and the new source needs its own, so the limit is now 21.

### Round 2
- **code 1 (times 5 hours late):** fixed in `lib/format.ts`, for `formatDate`, `formatDateTime` and `formatRelativeTime`. Checked first that every timestamp column is naive UTC and that no API answer converts to Colombia time. New cases in `format.test.ts`; this screen's fixtures now look like the API's answer and the tests check the time shown.
- **ux 1 (previous tab's rows under the new tab):** the list shows its skeleton while a tab loads and the counts stay. Test with a pending answer.
- **Notes taken:** the real `409` code in the test, a test that opens an attended pedido, a test for the toast after saving, and the old error no longer shows when the return dialog is opened again.
- **Notes left:** sharing `TextLink` and `StageTabs` with *Declaraciones*, and "Sin tarifa" for a total with no tariffs.
