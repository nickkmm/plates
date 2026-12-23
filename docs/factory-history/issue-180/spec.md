# Staff inbox for customer pedidos, and the point-of-sale prefill

> Issue #180: Build the staff "Pedidos de clientes" review and the point-of-sale prefill

## Summary

Staff get *Pedidos de clientes* (`/customer-pedidos`), an inbox laid out like *Declaraciones*: they read what a customer sent, return it with what to fix, or open the point of sale already filled in with it. Saving that order attends the pedido. The number waiting shows in the sidebar and on *Inicio*. The review and prefill APIs exist; the backend work is only what *Inicio* needs.

## Context

- **API, already merged:** `app/portal/staff_api.py` (`GET /api/customer-pedidos?status=`, `GET` and `PATCH /api/customer-pedidos/{id}`), `POST /api/order-drafts` with `customer_pedido_id`, and `POST /api/orders` with `customer_pedido_id`. Contract in `docs/WEB.md`, "Customer pedido staff endpoints".
- **Pattern to follow:** `frontend/src/features/declarations/`: `declarations-view.tsx` (split pane, URL state with `nuqs`), `stage-tabs.tsx`, `declaration-list.tsx` and `declaration-row.tsx` (arrow keys, Enter), `reject-dialog.tsx` (required note), `use-declarations.ts` (30 s refresh) and `use-pending-declaration-count.ts` (sidebar count sharing the list's request).
- **Point of sale:** `features/orders/hooks/use-prefill.ts` loads `?declaration_id=`; `draft-schema.ts` holds the draft's source, `order-body.ts` sends `declaration_id` (and `customer_pedido_id: null` today), `use-save-order.ts` handles `declaration_unusable`, `order-banner.ts` and `order-form-banner.tsx` show it, `load-order-section.tsx` asks before replacing.
- **Shell:** `features/shell/nav.ts` (`NAV_GROUPS`, `LANDING_ORDER`) and `app-shell.tsx` (`counts`).
- **Inicio:** `app/dashboard/service.py` (`_attention`, `_activity` and the two permission sets), `features/dashboard/{blocks,texts}.ts`, `attention-list.tsx`.
- **Boundary:** `tests/test_import_boundaries.py` lets only `main` import `portal`. `app/orders/customer_pedidos.py::CustomerPedidoGateway`, which `main` wires to the portal, is the existing way across.
- **21st.dev references:**
  - Support Inbox, https://21st.dev/@infiniterraetincelle/components/support-inbox: queue beside the open item, state filters with counts above the list.
  - Approval Inbox, https://21st.dev/@aadixc0de/components/approval-inbox: compact rows with one line of context.
  - Invoice Line Items Table, https://21st.dev/@olewandowski1/components/table-3: lines with quantity, unit price and value, and the total closing them.
  - Tabs with Count Badge, https://21st.dev/@coss.com/components/tabs-count-badge: counts in the tabs.

## Requirements

1. **Route** `/customer-pedidos` under `src/app/(app)/`: thin `page.tsx`, `loading.tsx` and `error.tsx`; the screen in a new feature `features/customer-pedidos/` with a public `index.ts`. Without `customer_pedidos.review` it shows "Sin permiso para esta pantalla" and makes no request.
2. **Page pattern 8, Split Pane**: heading with one line of help, tabs, compact list on the left, open pedido on the right. Below `lg` only one of the two shows, with *Volver a la lista*; no sideways page scroll at 375 px.
3. **URL state** (`nuqs`): the tab (`to_attend` by default, `returned`, `attended`) and the open pedido, `?pedido=<id>`. A reload or a shared link restores both; an unknown tab falls back to the default.
4. **Tabs** *Por atender*, *Devueltos*, *Atendidos* as links with their counts.
5. **List**: P-number, date sent, customer, number of lines (`1 línea`, `3 líneas`), and the order that attended it. Arrow keys move the selection; Enter moves the focus to the detail. Its own empty message per tab, skeleton, and error with *Reintentar*. Refetched every 30 s and on window focus.
6. **Detail**: state; customer (linked to `/customers?customer=<id>` with `customers.manage`) and document; payment method; the lines, each with `<Plate>` (both ends of a range), type, city, quantity, current tariff and estimated value, its `format_warnings`, and each of `other_orders` by number, linked to `/orders?order=<id>` with `records.view`; the estimated total in COP, saying that lines without a tariff are not included when `missing_tariff`; who sent, returned and attended it, and when; the return note when there is one; and, once attended, its order.
7. **Devolver para corregir**, only on *Por atender*: a dialog with a required note (1 to 1000 characters after trimming, with the API's messages). `400` on `return_note` shows under the field. On success: toast, the pedido stays open as *Devuelto*, the list and counts refresh, and the focus goes to the pedido's heading, because the button that opened the dialog is gone. On `409` the dialog closes, the message shows in a banner and the pedido and the lists reload. Any other failure keeps the typed note.
8. **Crear pedido**, only on *Por atender* and with `orders.capture`: a link to `/orders/new?customer_pedido_id=<id>`.
9. **Point of sale**: `?customer_pedido_id=` behaves like `?declaration_id=`: it loads through `POST /api/order-drafts`, asks before replacing what was typed, leaves the URL once settled, offers *Reintentar* after a network failure, and keeps a stored draft already linked to it. The two sources share one code path instead of a copy.
   - The draft's source gains `{kind: "customer_pedido", id, number}`; the order is dated today, as for a declaration.
   - The banner names the pedido by its P-number, linked with `customer_pedidos.review`, and lists the notices no field shows.
   - The save sends `customer_pedido_id`; the toast says the customer's pedido was attended, and its queries are invalidated.
   - `customer_pedido_unusable` on load or on save shows the API's message with the attending order linked. On save the draft keeps everything except the link, and the banner says so.
   - *Reemplazar* is not offered for a draft from a customer pedido, because the API refuses it.
10. **Sidebar**: *Pedidos de clientes* under *Ventas*, for `customer_pedidos.review`, with the *Por atender* count, sharing the default tab's request. It has a place in `LANDING_ORDER` and appears in the palette.
11. **Inicio**, only with `customer_pedidos.review`: `GET /api/dashboard` adds the attention item `customer_pedidos_to_attend` (count, `/customer-pedidos`; none for 0) and, in `activity`, the newest pedidos waiting to be attended ("Pedido de cliente P-… recibido", no customer name or username, linking to `/customer-pedidos?pedido=<id>`). `dashboard` reads them through `app/orders/customer_pedidos.py`; `tests/test_import_boundaries.py` does not change. The front end adds its words, icon and permission.
12. **Word on screen**: "Pedido de cliente" everywhere, never *Solicitud*.
13. No new `useEffect`, no code comments, no new dependency, migration or permission. A story per new component with its states.
14. **Docs**: `docs/FRONTEND.md` (new screen, *Inicio*, point of sale, sidebar), `docs/WEB.md` (dashboard, the `/customer-pedidos` page), `docs/DOMAINS.md` (the gateway's new reads), `docs/CUSTOMER_PORTAL.md` if it becomes wrong. `openapi.json` and the typed client are regenerated if the contract changes.
15. The PR body has the issue's "Review checklist" (6 points) and the improvements made, each with its reason.

## Acceptance criteria

1. `GET /api/dashboard` gives a user with `customer_pedidos.review` the `customer_pedidos_to_attend` item with its count and the activity of the pedidos waiting; the seeded production user gets neither; returned and attended pedidos don't count. API tests in `tests/api/test_dashboard_api.py`.
2. *Inicio* shows "Pedidos de clientes por atender" with its count, singular for 1, linking to `/customer-pedidos`. Vitest and stubbed Playwright.
3. The three tabs show their counts, and the tab and open pedido survive a reload. Playwright, API stubbed.
4. The detail shows the plate's other order as a link with `records.view` and as text without it, the format warnings, the estimated total, and the missing-tariff text only when it applies. Vitest.
5. Returning with a blank note sends nothing and shows the message; with a note it sends exactly `{"status": "returned", "return_note"}`, the pedido shows *Devuelto* and the focus is on its heading. Playwright.
6. A `409` on return shows its message and reloads the pedido. Vitest.
7. *Crear pedido* is absent without `orders.capture` and on returned and attended pedidos. Vitest.
8. `/orders/new?customer_pedido_id=7` fills the form, names the P-number in the banner, leaves the URL, and the save body carries `customer_pedido_id: 7` and `declaration_id: null`. Vitest.
9. `customer_pedido_unusable` on load and on save shows its message and the attending order, and the next save goes without the link. Vitest.
10. The `?declaration_id=` tests in `frontend/test/orders-prefill.test.tsx` and `frontend/e2e/orders-new.spec.ts` still pass.
11. The sidebar entry shows the *Por atender* count and is absent without the permission, with no request made. Vitest.
12. `axe` finds nothing on the list, the open pedido and the return dialog at 375 px, light and dark. Playwright.
13. One Playwright test against the real stack (gated by `E2E_BASE_URL`, like `declaration-stack.spec.ts`): a customer sends a pedido, staff return it with a note and the portal shows the note, the customer resends it, staff create the order from *Crear pedido*, the portal API gives the order's number, staff deliver it with a signature, and the portal API says delivered with the receiver's name. Its run is recorded in `build.md`.
14. Every new component has a `.stories.tsx` file.

## Out of scope

- The customer's *Enviados* screens in the end-to-end test (PR #298 is not merged): what the customer sees there is read from the portal API.
- Siigo; splitting a pedido into several orders; changes to prices, permissions or the schema.
- Search or filters in the inbox: the API has none.

## Assumptions

- **"Pedido de cliente", not *Solicitud*:** the glossary in `docs/FRONTEND.md` is still "to confirm", and the issue gives this as the fallback.
- **After returning, the pedido stays open** instead of opening the next one: staff see what the customer will read.
- **No single-key shortcuts** (the declarations have *A* and *R*): the issue doesn't ask for them.
- **Only pedidos still waiting appear in *Actividad reciente*:** the issue says "pending portal sends".
- **No customer name in the activity:** the declarations' rule for the home page.
- **`DRAFT_VERSION` stays:** the new source only adds a case, so every stored draft is still valid and raising it would delete drafts in use.
- **Landing order:** the new entry goes right after *Declaraciones*, so nobody who has a landing screen today gets a different one.
