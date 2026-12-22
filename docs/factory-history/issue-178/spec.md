# Customer portal shell and open pedido screen

> Issue #178: Build the customer portal shell and the open pedido screen

## Summary

- `/portal` gets its own shell (INGSE top bar, *Mi pedido*, user menu, theme toggle; no staff sidebar), replacing the `AccountFrame` placeholder.
- On the home, the portal user builds their open pedido: add, edit and delete plate or range lines, saved as they go, with per-field errors and duplicate warnings, an Excel import, and *Enviar a INGSE* with payment method and confirmation.
- A banner per returned pedido and a one-line empty state. Phone first.
- Front end only: the API (`app/portal/api.py`) exists. Tests are vitest, stories, and a Playwright spec with stubbed API plus axe.

## Context

- **Route today**: `frontend/src/app/(account)/portal/{page,loading,error}.tsx` renders `features/portal/components/portal-screen.tsx` inside `features/auth/components/account-frame.tsx` (`BrandFrame` + `useHomeGuard("/portal")` + *Cerrar sesión*); `portal-home.tsx` is the placeholder ("Pronto podrás armar y enviar tus pedidos desde aquí."). `docs/FRONTEND.md` "Portal (`/portal`)" describes it.
- **Redirects**: `src/lib/auth/home-path.ts` (`homePath`) and `use-home-guard.ts` (`useHomeGuard(home)`): staff shell passes `"/"`, the portal `"/portal"`, a pending change goes to `/account/password`. Keep using them.
- **Shell pieces to reuse**: `features/shell/components/top-bar.tsx` (`TopBar` with `menu`, `search`, `userMenu` slots; its logo links to `/`), `user-menu.tsx`, `components/theme-toggle.tsx`, `features/auth/components/sign-out-button.tsx`.
- **Components to use**: `components/plate.tsx` (`<Plate>`), `components/plate-input.tsx` (normalizing plate field), `components/file-dropzone.tsx` (`accept`, `maxSizeBytes`, `progress`, `error`), `components/confirm-dialog.tsx`, `components/toast.ts` (`toastSuccess`), `components/empty-state.tsx`, `components/form-banner.tsx`, `components/form-field.tsx`, `components/skeleton-variants.tsx`, `components/ui/select.tsx`, `radio-group.tsx`.
- **Constants**: `PLATE_TYPES` and `PAYMENT_METHODS` live in `features/orders/schemas.ts`; features may not import each other (`eslint-plugin-boundaries`, `frontend/eslint.config.mjs`).
- **API** (`docs/WEB.md` "Portal endpoints", typed client `src/lib/api/schema.d.ts`): `GET /api/portal/pedidos/open`, `POST /api/portal/pedidos/open/lines`, `PATCH|DELETE /api/portal/pedidos/open/lines/{line_id}`, `POST /api/portal/pedidos/open/import` (multipart `file`, 5 MB, `invalid_file`, `file_too_large`, `invalid_fields` with `lines.<i>.<field>`, `too_many_lines` 429), `POST /api/portal/pedidos/open/submit` (`{"payment_method"}`, `409 empty_pedido`), `GET /api/portal/pedidos?status=returned` (items with `number`, `returned_at`, `return_note`). Line body: every key `line_type`, `plate_type`, `plate_number`, `plate_to`, `quantity`, `city`; lines carry `warnings`.
- **Feature layout pattern**: e.g. `features/customers/` (`api/` query-key factory + hooks, `components/`, `context/`, `schemas.ts`, `index.ts`). E2E pattern: `frontend/e2e/customers.spec.ts` and `portal-access.spec.ts` (API stubbed with `page.route` on next dev, skipped behind the proxy, `AxeBuilder`).
- **Design references (21st.dev)**:
  - Checkout Cart, https://21st.dev/@infiniterraetincelle/components/checkout-cart: a list of items with inline quantity and delete, and a summary with one primary action (the lines list + *Enviar a INGSE*).
  - Invoice Line Items Table, https://21st.dev/@olewandowski1/components/table-3: compact line rows with type, quantity and a footer count (the line row and the plate count).
  - File Dropzone (joyco), https://21st.dev/@joyco/components/file-dropzone: a quiet dashed zone with one line of accepted types (*Importar Excel*).
  - Alert with Action Buttons, https://21st.dev/@sean0205/components/alert-with-action-buttons: a one-line banner with a trailing action (returned pedido banner).
  - Empty State (serafimcloud), https://21st.dev/@serafimcloud/components/empty-state: one line plus one action, no illustration.
  Take structure only; tokens, fonts and colors stay the project's (`.ux-profile.md`).

## Requirements

1. **Page pattern: Form (pattern 3, page context).** A narrow centered column (about 640 px on wide screens, 100% on phones), labels above fields, and the primary action *Enviar a INGSE* kept on screen (sticky at the bottom on phones). Phone (375 px) first, then tablet and 1280 px.
2. **Route group and shell**: move `/portal` to `frontend/src/app/(portal)/` with a `layout.tsx` rendering a `PortalShell` (in `features/portal/`). It has the INGSE `TopBar` (its logo links to `/portal` for portal users; add a prop to `TopBar` if needed, keeping staff behaviour), a *Mi pedido* nav link marked current, a user menu with the customer's name and *Cerrar sesión*, and the theme toggle. No staff sidebar, palette or search. It guards with `useHomeGuard("/portal")` and shows a skeleton until allowed. A session error shows the retry message `AccountFrame` shows today. Keep `loading.tsx` (skeleton) and `error.tsx` for the route, and remove the old `(account)/portal` files and the placeholder copy.
3. **Shared constants**: move `PLATE_TYPES` and `PAYMENT_METHODS` to a module under `src/lib/` and have `features/orders` import them from there, with no behaviour change. The portal uses them.
4. **Feature structure**: `features/portal/` gets `api/` (a query-key factory and TanStack Query hooks for the open pedido, the line add/update/delete, the import, the submit and the returned pedidos), `components/` (one component per file, under about 150 lines, each either fetching through a hook or rendering props), `context/` with `PortalPedidoProvider` and its hooks (the client state of the line being typed or edited, state and dispatch split and memoized, hooks throwing outside the provider), `schemas.ts` (Zod for a line), `index.ts`. Server data never goes into the context.
5. **Lines editor**:
   - Each stored line shows its plate (`<Plate>` with its type), or both ends of a range, its type, quantity and city, with *Editar* and *Eliminar*. A deleted line can be undone from the toast by adding it again.
   - The new-line form takes *Placa* or *Rango* (radio), *Tipo de placa* (select of `PLATE_TYPES`), *Placa* / *Desde* + *Hasta* (`PlateInput`), *Cantidad* (1 to 999, default 1, shown only for a range or when it differs from 1, as the build decides with the forms skill) and *Ciudad* (text; help line "Para las placas que no dependen de una ciudad usa COLOMBIA.").
   - *Agregar placa* posts the line and clears the form, keeping the type and city for the next one. Editing a stored line saves on blur or Enter with no save button. A quiet "Guardado" indicator (`aria-live="polite"`) shows after each successful write, and "Guardando…" while one is pending.
   - API `invalid_fields` show under their fields; client checks run on blur (required fields, range needs both ends). `too_many_lines` and network errors show in one banner at the top of the editor with how to recover.
   - `warnings` show under their line ("Ya la enviaste en el P-0231" as the API words it) and never block.
6. **Importar Excel**: a `FileDropzone` (`.xlsx`, 5 MB) that posts to `/open/import`. On success it refreshes the lines and toasts "Agregamos N placas" (real plural). `invalid_file` and `file_too_large` show in the zone. `invalid_fields` lists the first errors by line number ("Fila 3: ...", 1-based) in the zone. `too_many_lines` uses the API message. Nothing already stored is lost.
7. **Enviar a INGSE**: enabled when the pedido has at least one line. It opens a dialog asking *Forma de pago* (radio list of `PAYMENT_METHODS`, as stored), then shows the confirmation "Vas a enviar 11 placas. Después de enviarlo ya no puedes cambiarlo." The count is the sum of line quantities, with a real singular ("Vas a enviar 1 placa."). *Enviar pedido* posts the submit. Success closes the dialog, toasts "Enviamos tu pedido P-0001" with the returned number, and the editor shows the empty state. `409 empty_pedido` and network errors keep the dialog open with the message and a way to retry.
8. **Home states**: above the editor, one `FormBanner`-style banner per returned pedido ("El pedido P-0231 fue devuelto para corregir."), with no link until the sent pedidos screen exists. The empty state is "Aún no tienes placas en tu pedido." with *Agregar placa*, which focuses the first field of the new-line form, inside the editor frame. Loading shows a skeleton of the editor, and a failed load shows a retry inside the frame.
9. **Copy**: every string Spanish, tú, sentence case, verbs on buttons, real plurals, no em dashes, no exclamation marks (`docs/FRONTEND.md` "Writing the interface"). Business values as stored (`CARRO PARTICULAR`, `TRANSFERENCIA`).
10. **Accessibility**: labels on every field, 44 px targets, visible focus, the confirmation dialog traps and returns focus, and the "Guardado" indicator and errors are announced. Light and dark mode through tokens only, with no inline styles or new hex values.
11. **Tests**:
    - vitest for the provider (throws outside, reducer transitions), the line form (client validation, range fields, API field errors mapping), the plate count and plural copy, the submit dialog (count, singular, error kept) and the shell (nav, guard skeleton).
    - Stories for every new component with its states (empty, one line, many lines, warnings, errors, saving/saved, importing, submit dialog steps, returned banner, light/dark).
    - A Playwright spec `frontend/e2e/portal-pedido.spec.ts` on next dev with the API stubbed by an in-memory store (like `portal-access.spec.ts`): add three lines, reload (they persist), send with TRANSFERENCIA, see the P-number toast and the empty state; a stubbed returned pedido shows the banner; axe clean in light and dark at a 375 px viewport. Update `portal-access.spec.ts` if the placeholder copy it checks changes.
12. **Docs**: rewrite `docs/FRONTEND.md` "Portal (`/portal`)" for the new shell and screen (page pattern Form, route group `(portal)`, components, states), plus any other line of `docs/FRONTEND.md` that names `(account)/portal` or the placeholder. No new Markdown file.

## Acceptance criteria

1. `/portal` lives in `frontend/src/app/(portal)/` with `layout.tsx`, `page.tsx`, `loading.tsx` and `error.tsx`, and `(account)/portal` is gone. (Files.)
2. The shell renders *Mi pedido*, the user menu with the customer's name and *Cerrar sesión*, and the theme toggle, with no staff sidebar; a staff session is sent to `/`. (vitest on the shell, and the e2e.)
3. Adding a line calls `POST /open/lines` with every key, and editing calls `PATCH` on blur, with no save button. "Guardado" appears after a write, and API field errors appear under their fields. (vitest + e2e.)
4. Three added lines survive a reload. Sending with TRANSFERENCIA shows "Enviamos tu pedido P-…", and the empty state "Aún no tienes placas en tu pedido." follows. (`npx playwright test e2e/portal-pedido.spec.ts` on next dev.)
5. The confirmation reads "Vas a enviar 3 placas. Después de enviarlo ya no puedes cambiarlo." for three single plates and "Vas a enviar 1 placa. …" for one. (vitest.)
6. A returned pedido from `GET /api/portal/pedidos?status=returned` shows "El pedido P-0231 fue devuelto para corregir." (e2e + vitest.)
7. Importing an Excel posts multipart `file` to `/open/import` and refreshes the lines. `invalid_file` shows in the zone. (vitest with a mocked client.)
8. axe reports no violations on `/portal` at 375 px in light and dark. (The e2e spec.)
9. `PLATE_TYPES` and `PAYMENT_METHODS` come from `src/lib/`, and `features/portal` imports nothing from another feature. (`npm run lint` boundaries + file content.)
10. Every new component has a story file with its states. (Files.)
11. `docs/FRONTEND.md` "Portal (`/portal`)" describes the new screen. (File content.)

## Out of scope

- The *Enviados* screens, their nav link, the *Ver* link of the returned banner, and fixing or resending a returned pedido (next task).
- Staff screens for customer pedidos.
- Any API, schema or migration change.

## Assumptions

- **Moved to a `(portal)` route group.** The issue names `src/app/(portal)/`, and a layout there keeps the shell out of `(account)`, which stays for the password change.
- **A new line is posted by *Agregar placa*, while edits to stored lines save on blur.** A half-typed line can't be stored (the API needs every field), so "no save button" applies to edits.
- **Delete is undone from the toast (re-adding the line)** rather than with a confirmation. It is cheap and reversible (`surfaces` / FRONTEND.md "Undo for reversible actions").
- **City is free text with a help line, not the staff city list.** `/api/orders/cities` needs `orders.capture`, which portal users lack.
- **The plate count is the sum of line quantities.** A range of 9 is 9 plates, and that is what the customer is committing to.
- **The returned banner has no *Ver* link yet.** The screen it would open is the next task, and a dead link is worse than none.

## User amendments (2026-12-21, after trying the screen)

These win over the requirements above, "Out of scope" (no API change) included.

1. A range's *Cantidad* is calculated from both ends and can't be typed; the API refuses a quantity that doesn't match the range.
2. For car types the customer chooses 1 or 2 plates per car (default 2), which multiplies the count. Every other type is 1.
3. *Enviar a INGSE* stays enabled on an empty pedido: it says "Agrega al menos una placa para enviar tu pedido." and focuses the plate field.
