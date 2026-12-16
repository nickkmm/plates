# Point-of-sale screen at /orders/new

> Issue #150: Build the point-of-sale screen in Next

## Summary
- Specifies the one-screen point of sale at `/orders/new`: header, customer, plate lines, sticky summary, early duplicate warnings, local draft and shortcuts, with the same business rules as `/ingest`.
- Almost all the work is in `frontend/src/features/orders/`. The only API addition is `GET /api/orders/cities`, for the city suggestions.
- The draft holds personal data, so it belongs to one user and is removed on logout, including the logout of the remaining Jinja pages.
- The live menu, the "Nuevo pedido" command and nginx don't change: they stay on `/ingest` until the next task.
- Small additive changes to shared code are needed (`Combobox`, `toastSuccess`, `ApiError`), because today they hide a failed search, can't carry a link and drop the `409` details.

## Context

**Today.** `app/web/templates/ingest.html` and `app/orders/routes/ingest.py` are the parity source (fields, locks, city and price prefill, notices). `app/orders/service.py` `create_order` holds the rules, shared with `POST /api/orders` (`app/orders/api.py`, `schemas.py`; contract in `docs/WEB.md`, "Orders endpoints"). Vocabularies, plate formats and their messages are in `app/shared/normalize.py`.

**API behaviour that shapes the screen**
- `create_order` answers with the first failing check only. Field keys are `order_date`, `requested_by`, `payment_method`, `customer.document_type`, `customer.document_number`, `lines` and `lines.<i>.<field>`, where `i` is the position in the submitted `lines`.
- It silently skips a line with a blank `plate_type`, and accepts a blank `order_number`. Today only the browser's `required` stops those.
- The order-number check runs before the plate check, so one save can meet both `409`s. `replace` skips both checks.
- A blank `unit_price` is saved with the current tariff of the type, or with no price when the type has none.
- `409 order_number_exists` lists the orders without plate counts. `GET /api/orders?order_number=` gives `plate_count` (sum of quantities).
- `GET /api/orders` accepts `orders.capture` alone only with a non-blank `plate_number` or `order_number`. Both lookups are exact.
- `GET /api/customers?q=` returns a summary without relation, address or neighborhood; `GET /api/customers/{id}` returns them all. `GET /api/plate-type-prices` also accepts `orders.capture`.
- `resolve_or_create_customer` never overwrites a stored customer value, and maps spelling variants of a name to one customer.
- No API offers cities. `orders_repository.distinct_cities` (`app/orders/repository/plates.py`) feeds today's datalist.

**Front end to reuse**
- `src/components/`: `Combobox`, `PlateInput`, `MoneyInput`, `FormField`, `FormBanner`, `ConfirmDialog`, `KeyboardHint`, `PageHeader`, `Plate`, `toast.ts`, skeleton variants; `ui/alert-dialog`.
- `src/lib/`: `format.ts`, `dates.ts` (`todayInBogota`), `api/errors.ts`, `api/retry.ts`, `auth` (`useSession`, `usePermission`).
- `@/features/customers` (`customerKeys`, `useCustomer`, vocabularies, per-type rules) and `@/features/pricing` (`usePrices`), through their `index.ts` only. Export from there what is missing, such as `allowsAddress` and `allowsDocumentRelation`.
- Route, context, test and e2e patterns: `src/app/(app)/inventory/`, `features/pricing/context/price-editing-context.tsx`, `frontend/test/`, `frontend/e2e/customers.spec.ts` (stubs the API with an in-memory store).

**Gaps in shared code**
- `useDebouncedSearch` turns a failed search into "Sin resultados", which would invite creating a customer that exists. `Combobox` also has no way to be focused from outside or to show a field error.
- `toastSuccess` only supports Undo, not a link. `ApiError` keeps `fields` but drops the `orders` / `plates` of a `409`.

**Logout.** `features/shell/components/shell-user-menu.tsx` logs out and loads `/login`. The Jinja pages log out with the form in `app/web/templates/_nav.html`. Both share the origin, and so `localStorage`.

**PR #255 (issue #153, open)** also creates `features/orders/` (`order-keys.ts`, `use-order.ts`, `use-orders.ts`, `schemas.ts`, `index.ts`) and redirects `/records/<id>` to `/orders?order=<id>`.

**Design references (21st.dev)**: inspiration only, no code or packages.
1. Checkout Cart, https://21st.dev/@infiniterraetincelle/components/checkout-cart: two columns, lines left, compact summary with the total and one primary button right.
2. Checkout Form, https://21st.dev/@ruixen.ui/components/checkout-form: summary grouped by hairlines, with the total beside the action; a model for the narrow-screen bar.
3. Invoice Form with Line Item Dialog, https://21st.dev/@felipemenezes098/components/tsf-advanced-02: client, then lines, then a full-width "add line" button. Keep our lines inline, not in its dialog.
4. Invoice Line Items Table, https://21st.dev/@olewandowski1/components/table-3: dense line rows, right-aligned tabular amounts.
5. Combobox, https://21st.dev/@isaiahbjork/components/primitive-combobox: trigger, search field and options in one popover.

## Requirements

### Route and layout
1. `src/app/(app)/orders/new/` has a thin `page.tsx` (title "Nuevo pedido"), `loading.tsx` (skeleton of both columns) and `error.tsx`. The screen needs `orders.capture`; without it, the usual "Sin permiso para esta pantalla" state shows.
2. **Page pattern: Form** (`page-patterns` no. 3, page variant), in two columns: form left, sticky summary right. No card around every field group. On narrow screens it is one column, and the total and *Guardar pedido* stay reachable in a bottom bar that never covers the focused field. The page never scrolls sideways from 375 px up. Controls are 44 px tall.
3. The screen follows `docs/FRONTEND.md`, "Rules" and "Writing the interface": tokens only, light and dark, one component per file under about 150 lines, a component fetches or renders but not both, and "tú".

### Draft state
4. `features/orders/context/` exports `OrderDraftProvider` and hooks, including `useOrderDraft`, which throws outside the provider. State and dispatch are separate, memoized contexts; the raw contexts are not exported. The draft is the only owner of the typed values (a reducer), validated with a Zod schema in `features/orders/`. Server data (tariffs, the stored customer, duplicate lookups) stays in TanStack Query.
5. The draft is saved to `localStorage` with a debounce, flushed when the page is hidden, and restored on reload. It uses one key and stores the user id and a format version. A draft of another user, of another version or unreadable is discarded without being shown. Blocked or full storage never breaks the screen.
6. The draft is cleared after a successful save, by *Descartar borrador*, and on logout from both the Next user menu (only once logout succeeds) and the Jinja `_nav.html` form. A pending debounced write must not bring a cleared draft back. An expired session keeps it, so the same user finds it after signing in. Put the shared removal in `src/lib/`, so `shell` doesn't import `orders`.
7. *Descartar borrador* asks with `ConfirmDialog` when something has been typed, then resets the form. Duplicate or replace confirmations are never stored.

### Header
8. Fields: N.º de pedido (required), Fecha (required), Forma de pago (required, nothing chosen at first), Tipo de comprobante, N.º de comprobante, Guía, Referencia del cliente, Fecha de entrega, Fecha de pago, Responsable del despacho, Quien recibe, Observaciones. Choices are the stored vocabularies. Required fields are marked.
9. Fecha defaults to today in Bogotá and can't be in the future. Until the user changes it, it is today at the moment of saving, so a draft left overnight doesn't keep yesterday's date.

### Customer
10. The combobox searches `GET /api/customers?q=` (name or document). A failed search shows an error in the list, not "Sin resultados", and offers no creation.
11. *Crear cliente nuevo* opens the fields inline: Nombre (prefilled with what was typed), Tipo de cliente, Tipo de documento, N.º de documento, Propietario/Poseedor, Teléfono, Correo, Dirección, Barrio, Municipio. If the typed name equals a found customer's, ignoring case and accents, that customer is selected instead. Nothing is created until the order is saved.
12. Document type and number are required. A name with digits is refused with the API's message. A non-blank Correo must be valid. Propietario/Poseedor applies only to `CLIENTE`; Dirección, Barrio and Municipio only to `GESTOR` and `CLIENTE`. A type that excludes a field disables and clears it.
13. For an existing customer, the values from `GET /api/customers/{id}` show locked and the missing ones can be filled in. The request sends locked values too. Saving waits for that answer; if it fails, the block shows the error with *Reintentar*. One help line says where to correct a locked value, with a link to `/customers` only for `customers.manage`.

### Plate lines
14. Line types: *Placa*, *Rango*, *Reposición*, *Pedido anulado* (`anulada_orden`), *Placa anulada* (`placa_anulada`), *Muestra*. Each line has type, Tipo de placa (the 7 `PLATE_TYPES`), Placa (Desde / Hasta for *Rango*), Cantidad, Ciudad, Motivo, Marca del vehículo and Valor.
15. Plate fields: *Reposición* and *Pedido anulado* take none; only *Rango* has Hasta, and both ends are required. Changing the type clears what no longer applies. *Placa* and *Placa anulada* may be left without a number, as today. The per-type format (patterns and messages equal to `normalize.py`) applies to every typed number except in *Muestra*, which accepts any text.
16. A new line starts as today: *Placa*, `MOTO PARTICULAR`, quantity 1. Cantidad is a whole number from 0. Tipo de placa can't be blank.
17. Ciudad is required except on *Pedido anulado*. It accepts free text and suggests the cities of requirement 29. For types other than `CARRO PARTICULAR` and `CARRO PÚBLICO`, a blank city becomes an editable `COLOMBIA`. Switching to one of those two removes a suggested `COLOMBIA` but keeps a typed city.
18. Valor is prefilled from the tariff and editable. Choosing another plate type replaces it with that type's tariff when there is one. A type without a tariff stays blank and can be saved. If tariffs fail to load, the screen says so with *Reintentar* and stays usable.
19. *Agregar placa*, `Alt+N` and `Enter` in a line's text field add a line and focus its first plate control. `Enter` while choosing from an open list only chooses. Removing the last line leaves one blank line, and focus goes to a sensible neighbour.

### Summary
20. The summary shows the customer, the lines (with `<Plate>`), the plate count with real plurals, the payment method, the total, *Guardar pedido* and *Descartar borrador*. The total follows the API's rule: price times quantity, without *Pedido anulado* and *Placa anulada*. A blank price counts as the type's tariff, since that is what gets saved. Lines with no price at all are left out, and one line says how many.

### Warnings while typing
21. A debounced exact lookup of the order number, and of every valid plate number (for *Rango*, Desde, as the save does), shows "Ya está en el pedido 4127" next to the field; several orders are all named. Skip the values `is_real_plate` excludes and *Pedido anulado* lines. A plate repeated in the order is flagged on its lines. An answer for an older value is never shown. Warnings don't block typing or saving, and a failed lookup is silent because the save checks again.
22. Order links go to `/records/<id>` in a new tab, as plain links, only with `records.view`; otherwise the same text has no link.

### Saving
23. *Guardar pedido* and `Ctrl+Enter` validate first. Errors show under their fields, and focus moves to the first one. Fields are also validated on blur, and an error clears when its field changes. The button stays clickable while there are errors.
24. Only one request can be in flight, however many clicks or shortcuts arrive. The form can't be edited while it runs.
25. `409 order_number_exists` opens a dialog naming the existing orders, with *Cancelar*, *Guardar de todas formas* (`confirm_order_duplicate`) and *Reemplazar*. *Reemplazar* opens a `ConfirmDialog` that names each order and how many plates are permanently deleted, and says it can't be undone. Those counts come from a fresh `GET /api/orders?order_number=`. Without them the replacement can't be confirmed, and the dialog offers *Reintentar*.
26. `409 duplicate_plates` opens a dialog listing each plate with its orders, or saying it is repeated in this order, with *Cancelar* and *Guardar de todas formas* (`confirm_duplicate`). If the order number was already confirmed in this attempt, that flag is sent again. Cancelling or editing forgets every confirmation.
27. Other errors: `400` messages go under their fields, line errors on their line. `order_delivered`, `403`, `invalid_body`, network and unexpected errors show the API's message in one banner at the top. Every failure keeps everything typed.
28. On `201`: toast "Pedido 598 guardado" ("Pedido 598 reemplazado" after a replacement) with a *Ver pedido* link under the rule of requirement 22. The form resets, the draft is cleared, focus returns to the first field, and the order, customer and city queries are invalidated.

### City suggestions API
29. `GET /api/orders/cities` answers `{"items": ["CALI", ...]}` from `distinct_cities`, most used first, through `app/orders/service.py`. It needs `orders.capture` and carries `Cache-Control: no-store`. Regenerate `openapi.json` and `schema.d.ts`. If it fails, the city field still accepts text.

### Shortcuts and navigation
30. `Ctrl+Enter`, `Alt+N` and `/` (focuses the customer; ignored while typing in a field) work only on this screen and do nothing while a dialog or the palette is open. They show with `KeyboardHint`. `nav.ts`, the palette's "Nuevo pedido", `deploy/nginx/` and `/ingest` stay as they are.

### Shared code, tests and docs
31. Changes to `Combobox`, `toastSuccess` and `ApiError` are optional additions: existing callers and tests keep working. Their new states get stories and tests.
32. If PR #255 has merged into the base, reuse its `orderKeys`, hooks and schemas and extend its `index.ts`. Otherwise create `orderKeys` with the same shape (`all`, `lists()`, `list()`, `details()`, `detail()`).
33. Tests: pytest for the cities endpoint; Vitest for the reducer, totals, line rules, request body and draft storage; Storybook stories for each presentational component in its states; `frontend/e2e/orders-new.spec.ts`, stubbed like `customers.spec.ts`.
34. Docs: `docs/FRONTEND.md` ("Point of sale", and the changed shared components), `docs/WEB.md` (the cities endpoint, the `_nav.html` logout), `docs/MIGRATION_PLAN.md` (the endpoint in the orders row), `frontend/README.md` (the new e2e spec) and `CLAUDE.md` (`/orders/new` exists, not routed yet).
35. `build.md` carries the material for the PR description: the "Review checklist" (the 6 points of the issue, each with how it was verified, including one save against the real Flask API), the parity list against `ingest.html` with every intentional removal, and the improvements made with their reasons, or that there were none.

## Acceptance criteria
Playwright criteria are tests in `frontend/e2e/orders-new.spec.ts`, run with `cd frontend && npx playwright test e2e/orders-new.spec.ts`.

1. Playwright: a user with `orders.capture` opens `/orders/new` directly, creates an order with a new customer and two lines, and sees the success toast. The order is then in the stubbed `GET /api/orders`, the form is blank and a reload shows no draft.
2. Playwright: typing an existing plate shows "Ya está en el pedido <n>" before saving; saving then opens the duplicate dialog, and *Guardar de todas formas* saves. The same warning appears for an existing order number.
3. Playwright: an order that meets both conflicts saves after two confirmations, and the last request carries both `confirm_order_duplicate` and `confirm_duplicate`.
4. Playwright: *Reemplazar* shows the order and its plate count before sending `replace: true`. An `order_delivered` answer shows the API's message and keeps the typed data.
5. Playwright: reloading keeps the draft; *Descartar borrador* clears it for good; a session with another user id never sees it; logging out from the user menu removes it from `localStorage`.
6. A test in `tests/web/` checks that the logout form in `_nav.html` removes the same storage key.
7. Playwright: two quick `Ctrl+Enter` presses send one `POST`. `Alt+N` adds a line, `Enter` in a plate field adds a line, and `/` focuses the customer but types a slash inside a text field.
8. Playwright: after a network error and after a `400` with `lines.1.city`, everything typed is still there, and the latter message shows on the second line.
9. Playwright: without `records.view` the warning has no link; without `orders.capture` the page shows "Sin permiso para esta pantalla".
10. Playwright: `axe` finds no violations in light and dark, with the form filled in and with a dialog open. At 375 px the page has no horizontal scroll.
11. Vitest: draft totals (voided and annulled lines, blank price with and without tariff, quantity 0) and `useOrderDraft` throwing outside its provider.
12. Vitest: the rules of each of the six line types, the city and price prefill, the plate formats of the 7 types, the customer fields per type, and that a stored customer's values are locked and still sent.
13. Vitest: a draft that is corrupt, of another version or of another user is discarded, and a failing `localStorage` doesn't throw.
14. Vitest: a failed customer search shows an error and no create option.
15. Pytest in `tests/api/`: `GET /api/orders/cities` answers the cities most used first with `no-store`, `401` without a session and `403` without `orders.capture`.
16. `cd frontend && npm run gen:api:check` passes, and `tests/api/test_openapi.py` passes with the new endpoint in `openapi.json`.
17. `cd frontend && npm run lint && npm run typecheck && npm run test -- --run && npm run build` pass, and the new stories pass the Storybook e2e described in `frontend/README.md`.
18. `git diff origin/main -- deploy/nginx frontend/src/features/shell/nav.ts app/web/templates/ingest.html app/orders/routes/ingest.py` is empty, and "Nuevo pedido" in `command-palette.tsx` still opens `/ingest`.
19. The docs of requirement 34 describe the screen and the endpoint, and `build.md` has the content of requirement 35.

## Out of scope
- File and declaration prefill, sending `declaration_id`, and the upload drop zone.
- Routing `/orders/new` in nginx, moving the menu or the palette command, and changing or retiring `/ingest`.
- Siigo (order number assigned on save, cards, due dates) and editing existing orders.
- The delivery panel and the signature pad on this screen.
- Changes to `create_order`, `POST /api/orders`, the database schema or the permissions.
- Calculating a range's quantity, new validations the API doesn't have, or more than one draft.

## Assumptions
- **The draft uses a reducer with Zod, not React Hook Form.** The issue asks for a context that owns the whole order; a second form store would hold the same values twice.
- **Another user's draft is deleted, not kept for its owner.** On a shared computer, privacy matters more than an unfinished order.
- **The Jinja logout also removes the draft.** Intake says "removed on logout", and staff will keep using Jinja pages after this screen goes live. It is one line in a shared template.
- **The plate count in *Reemplazar* is the sum of quantities.** It is the only count the API gives, and what the orders list calls "Placas". Today's message counts rows.
- **The post-save counters are dropped** (orders, reposiciones, duplicates): the `201` doesn't return them, and the design asks for a toast. The order detail shows the same data.
- **A blank price counts as the tariff in the total**, so the total on screen matches what is saved.
- **The "Nuevo pedido" command shows no new shortcut**, because it still opens `/ingest`. The three shortcuts are shown on the screen.
- **Design searches were limited to 21st.dev components**, since the references needed are form layouts, not landing pages.
