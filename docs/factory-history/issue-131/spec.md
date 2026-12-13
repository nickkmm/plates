# Build the customers screen in Next and retire the Jinja pages

> Issue #131: Build the customers screen in Next and retire the Jinja pages (pilot)

## Summary
- `/customers` becomes a Next screen: a searchable, filterable table with a side panel that edits a customer and lists their ownership cards. It uses the customers API from #130, and the API does not change.
- Routing moves to Next. A new `deploy/nginx/routes/customers.conf` sends the paths there, `/customers/<id>` permanently redirects to `/customers?customer=<id>`, and the nav entry stops being legacy.
- `customers.html`, `customer_detail.html`, the Flask `/customers` routes and their web tests are deleted. Every Jinja link to those routes is repointed to the new URL.
- This is the phase-4 pilot. The PR records what the pattern taught, and `docs/FRONTEND.md` and `docs/WEB.md` are updated to match.

## Context

**API (done in #130, unchanged here).** `app/customers/api.py` and `app/customers/schemas.py` define these endpoints. `docs/WEB.md`, "Customers endpoints", has the full table.
- `GET /api/customers?q=&type=` returns `{items: CustomerSummary[]}` (id, name, type, document_type, document_number, phone, email, municipality). Results are ordered by name. `q` matches the name or the document number. An unknown `type` gets 400 `invalid_filter`.
- `GET /api/customers/{id}` returns `CustomerOut` (11 columns) or 404.
- `PATCH /api/customers/{id}` takes a partial body. An omitted key keeps its value; `null` or a blank string clears it. It returns 400 `invalid_fields` with `fields` (a `FieldErrorResponse`), 400 `invalid_body`, 404, or 409 `customer_name_exists`. Writes need `customers.manage`; reads also accept `orders.capture`.
- `GET /api/customers/{id}/ownership-cards` returns `{items: OwnershipCardOut[]}` or 404.
- The typed client already has these paths in `frontend/src/lib/api/schema.d.ts`.
- The rules: `app/customers/service.py` (`apply_type_rules`: `document_relation` only for `CLIENTE`, address/neighborhood/municipality only for `GESTOR`/`CLIENTE`; `MSG_NAME_REQUIRED` "El nombre no puede quedar vacío."). The vocabularies are in `app/shared/normalize.py`: `CUSTOMER_TYPES = ("TRÁNSITO", "EMPRESA", "GESTOR", "CLIENTE")`, `DOCUMENT_TYPES = ("NIT", "CÉDULA", "CÉDULA DE EXTRANJERÍA", "OTROS")` and `DOCUMENT_RELATIONS = ("DUEÑO", "POSEEDOR", "OTROS")`.

**Today's screen (parity source).**
- `app/customers/routes.py` has `GET /customers` (`?q=` matches only the name, case-insensitive), `GET /customers/<id>` (an unknown id redirects to the list) and `POST /customers/<id>` (saves every field; on a validation or 409 error it re-renders with the message in a top box).
- `app/web/templates/customers.html`: a search box with Buscar and Limpiar, and a table of Nombre, Tipo, Teléfono, Correo, Datos (a badge, "completo" or "sin datos") and Editar. It has two empty messages: no match for the query, and no customers at all.
- `app/web/templates/customer_detail.html`: the form has Nombre (required), Tipo de cliente, Tipo de documento, N° de documento, Propietario/Poseedor (enabled only for `CLIENTE`), Teléfono, Correo (`type=email`), Dirección, Barrio and Municipio. The last three are enabled only for `GESTOR`/`CLIENTE`. Changing the type disables those fields and clears them. Below the form, the "Tarjetas de propiedad" table (Licencia, Placa, Tipo de vehículo, Matriculado en, Marca) shows only for `CLIENTE`, with an empty line when there are no cards.

**Links to the Flask routes that must not break.**
- `app/web/navigation.py`: the `NAV_ITEMS` entry `"customers.customers"` and its active endpoints. `_nav.html` and `landing_url()` call `url_for(endpoint)` on it.
- `app/web/templates/declaration_detail.html` lines 188 and 282 use `url_for('customers.customer_detail', ...)`.
- `app/web/templates/ingest.html` line 171 uses `url_for('customers.customers')`.
- `app/web/app.py` imports and registers `customers_bp`, and its module docstring lists the routes.
- Tests that touch the HTML routes: `tests/web/test_customers.py`, `tests/web/test_customer_save_validation.py`, `tests/web/test_csrf.py` (the customer POST around line 131), `tests/web/test_permissions.py` (lines 87 and 116 list `/customers` as a Flask page), and `tests/web/test_declarations.py` (lines 439, 443 and 501 assert `/customers/<id>` links).

**Front end to reuse.** Read `frontend/README.md` and `docs/FRONTEND.md`, "Rules", "Shared list components" and "Shared form components".
- The shell is `frontend/src/app/(app)/layout.tsx`. `(app)/loading.tsx` and `(app)/error.tsx` are the patterns for route skeletons and errors.
- `frontend/src/features/shell/nav.ts` has the customers entry with `legacy: true`. `frontend/test/shell-nav.test.ts` asserts every entry is legacy.
- `frontend/src/features/auth/` is the existing feature layout (`api/use-login.ts` uses `api` from `lib/api/client.ts` plus `unwrap` from `lib/api/errors.ts`, `schemas.ts` and `index.ts`).
- Shared composites in `frontend/src/components/`: `DataTable` (`data-table/`, with `onRowClick` and the `loading`/`empty`/`error` slots), `FilterBar`, `SidePanel`, `PageHeader`, `EmptyState`, `StatusBadge`, `skeleton-variants`, `toast.ts` (`toastSuccess`/`toastError`), `Plate` and `ui/select`, `ui/input`, `ui/label`, `ui/table` and `ui/button`.
- Auth: `frontend/src/lib/auth` (`usePermission`, `<Can>`).
- `ApiError` (with `status` and `code`) is in `lib/api/errors.ts`. Its `apiErrorFromBody` keeps only `code` and `message`, so the `fields` of a 400 `invalid_fields` must be read from the raw error body.
- `nuqs` is already mounted in `frontend/src/app/providers.tsx`.
- The e2e pattern is `frontend/e2e/shell.spec.ts`: Playwright on `next dev` with `/api` stubbed through `page.route`, plus `@axe-core/playwright`. The Storybook a11y run is `frontend/e2e-storybook/stories.spec.ts`.
- The redirect can live in `frontend/next.config.ts` (`redirects()`), so it also works under `next dev` for Playwright.

**Routing.** `deploy/nginx/routes/README.md` already shows the `customers.conf` two-block pattern (`location = /customers` and `location /customers/`, each `proxy_pass $front;`, no `proxy_set_header`). `login.conf` and `shell.conf` are the existing examples.

**Design references.** The 21st MCP tools were not available to the spec step (see Assumptions). The builder runs the `docs/FRONTEND.md` "Design workflow" step 1 searches before coding: a searchable data table with filters, a record side panel or sheet with an edit form, and an inline form field error state. It records 3 to 5 references (name, URL, what each is a reference for) in `build.md`.

## Requirements

**Page pattern: Pattern 1, List / Index.** The edit surface is a slide-over (the existing `SidePanel`), not a separate page.

1. **Route files.** Add `frontend/src/app/(app)/customers/page.tsx` (thin: it renders the feature's screen component), `loading.tsx` (a skeleton of the header, filter bar and table rows built from `skeleton-variants`) and `error.tsx` (same shape as `(app)/error.tsx`).
2. **Feature folder.** Add `frontend/src/features/customers/` with:
   - `api/`: a `customerKeys` factory (`all`, `lists()`, `list(filters)`, `details()`, `detail(id)`, `ownershipCards(id)`) and the hooks `useCustomers(filters)`, `useCustomer(id)`, `useCustomerOwnershipCards(id)` and `useUpdateCustomer()`. They go through `api` and `unwrap`.
   - `components/`, and `context/` only if a piece of client state is actually shared across depths. URL state and server data never go in Context.
   - `schemas.ts`: the Zod form schema and the three vocabularies as constants equal to `app/shared/normalize.py`.
   - `index.ts`: the public API.

   Follow the folder rules in `docs/FRONTEND.md`: one component per file, under ~150 lines, and a component either fetches or renders props.
3. **URL state.** Search `q`, type filter `type` and open customer `customer` (an integer) live in the URL through `nuqs`. Typing in the search updates `q` debounced (about 300 ms) and the list query follows it. The type filter is a `Select` with "Todos" plus `CUSTOMER_TYPES`, shown as stored and 44px tall (`data-[size=default]:h-11`). The `FilterBar` clear button resets `q` and `type`. Reloading the page restores the filters and the open panel.
4. **Table.** Use `DataTable` with these columns:
   - Nombre (plus a `StatusBadge` "Sin datos" with tone `warning` when type, document number, phone, email and municipality are all empty, for parity with today's "Datos" badge)
   - Tipo
   - Documento (`document_type` and `document_number`, e.g. "NIT 900123456"; the number alone when there is no type)
   - Teléfono
   - Municipio

   An empty value renders as an empty cell. Clicking a row, or pressing `Enter` on it, sets `?customer=<id>` and opens the panel. Rows have a resting hover/focus affordance. The table sits in a visible bordered frame, and so do its empty, loading and error states. Use the API's order and `DataTable`'s client-side sorting. There is no pagination: the API returns every match.
5. **List states.**
   - Loading: `DataTable` skeleton rows.
   - Error: one line saying the list could not be loaded, plus a "Reintentar" button that refetches. The message comes from the `ApiError`.
   - Empty with no filters: "Sin clientes todavía".
   - Empty with filters: "Sin clientes que coincidan con la búsqueda", with a "Limpiar filtros" action.

   Copy follows `docs/FRONTEND.md`, "Writing the interface": no em dashes and no exclamation marks.
6. **Header.** A `PageHeader` titled "Clientes" with at most one line of description, or none. Today's paragraph about how fields fill themselves explains internals and is dropped.
7. **Permission.** The screen is for `customers.manage`, as today. A signed-in user without it sees a `StatusMessage` saying they have no permission for this screen and that an administrator can grant it. The API still enforces the permission.
8. **Side panel.** It is open while `?customer` is set. Closing it (Esc, the close button or "Cancelar") removes the parameter, and focus returns to the row. The title is the customer's name.
   - While the detail loads, the panel shows a skeleton.
   - A 404 shows "No encontramos este cliente" with a "Cerrar" action. It must not crash and must not show the error boundary.
   - Any other load error shows its message with "Reintentar".
9. **Edit form in the panel.**
   - The panel body is the edit form, built with React Hook Form and Zod and prefilled from `GET /api/customers/{id}`.
   - Fields and labels match today: Nombre, Tipo de cliente, Tipo de documento, N.º de documento, Propietario/Poseedor, Teléfono, Correo, Dirección, Barrio and Municipio.
   - Each select has a "Sin definir" option for empty.
   - Type rules mirror `apply_type_rules`. Propietario/Poseedor is enabled only when the type is `CLIENTE`. Dirección, Barrio and Municipio are enabled only for `GESTOR`/`CLIENTE`. Changing the type to one that excludes a field disables it and clears it.
   - Zod rules: the name is required ("El nombre no puede quedar vacío."). The vocabularies are limited to their lists. A non-empty email must be a valid address, for parity with today's `type=email` (a message that says what to type).
   - Validation runs on blur and on submit, and errors clear as the field is fixed. Each error appears under its field (`aria-describedby`, `aria-invalid`).
   - The footer has "Guardar cambios" (primary) and "Cancelar".
10. **Save.**
    - `useUpdateCustomer` sends `PATCH` with **only the changed fields**: dirty fields only, blanks sent as `null`.
    - On success it writes the response into `customerKeys.detail(id)` and invalidates `customerKeys.lists()` only. The ownership cards are not refetched. The form resets to the saved values and a `toastSuccess("Cliente guardado")` is shown. The panel stays open.
    - While saving, the save button shows its loading state and is disabled.
    - 400 `invalid_fields`: each `fields` entry is set as that field's error. Read it from the error body; extend `lib/api/errors.ts` minimally if needed, e.g. an optional `fields` on `ApiError`.
    - 409 `customer_name_exists`: the API message appears under Nombre.
    - Any other error (400 `invalid_body`, 403, 404, network): one banner at the top of the panel with the `ApiError` message. The typed values are kept.
    - An expired session is handled by the existing refresh/redirect in `lib/api/client.ts`.
11. **Ownership cards.**
    - Under the form, a section "Tarjetas de propiedad" lists `GET /api/customers/{id}/ownership-cards` with Licencia, Placa, Tipo de vehículo, Matriculado en and Marca.
    - The plate number is always rendered with `<Plate>`. The API has no plate type, so pass an empty type to get the neutral style.
    - The section shows when the customer's stored type is `CLIENTE` or the customer has at least one card.
    - Empty: "Sin tarjetas de propiedad".
    - It has its own loading (skeleton) and error state, and does not block the form.
12. **Redirect.** `/customers/<digits>` answers a permanent redirect to `/customers?customer=<digits>`, implemented in `frontend/next.config.ts` `redirects()` so it works in `next dev` and in production. A non-numeric `/customers/<x>` falls to the existing not-found page.
13. **nginx.** Add `deploy/nginx/routes/customers.conf` with `location = /customers` and `location /customers/`, each `proxy_pass $front;` and a one-line comment like the other route files. No `proxy_set_header`. Add it to the list in `deploy/nginx/routes/README.md`.
14. **Nav.**
    - In `frontend/src/features/shell/nav.ts`, set the customers entry to `legacy: false` (href stays `/customers`), and update `frontend/test/shell-nav.test.ts` to match.
    - In `app/web/navigation.py`, the customers entry must yield the URL `/customers` for `_nav.html` and `landing_url()` without `url_for('customers.customers')`. Use the smallest change, e.g. let an entry carry a literal path that is used as is. Its active-endpoint tuple becomes empty.
15. **Delete Flask's customer pages.**
    - Delete `app/web/templates/customers.html`, `app/web/templates/customer_detail.html` and `app/customers/routes.py`. Remove the blueprint's import and registration from `app/web/app.py` and update its docstring.
    - Delete `tests/web/test_customers.py` and `tests/web/test_customer_save_validation.py`.
    - Remove the customer-save case from `tests/web/test_csrf.py`.
    - Drop `/customers` from the Flask page lists in `tests/web/test_permissions.py`, or assert it is now a 404 on Flask.
    - Keep `app/customers/service.py`, `repository.py`, `api.py` and `schemas.py`. Update their docstrings where they mention the Jinja route.
16. **Repoint Jinja links.**
    - `declaration_detail.html` (both links) goes to `/customers?customer={{ id }}`, still only for admins.
    - `ingest.html` line 171 goes to `/customers` (change only the href).
    - Update the `tests/web/test_declarations.py` assertions to the new URL.
    - After this, no `url_for('customers.` remains anywhere in `app/`.
17. **Tests.**
    - Vitest + Testing Library in `frontend/test/`: the Zod schema; the form's type rules (disable and clear); "only changed fields are sent"; 400 `invalid_fields` errors under their fields; 409 under Nombre; the success toast; the panel's 404 state; the list's empty and filtered-empty states.
    - A pytest case that a customers-only user's `landing_url` is `/customers` and that Flask answers 404 to `GET /customers`.
18. **Playwright.** Add `frontend/e2e/customers.spec.ts`, stubbing `/api/auth/*` and `/api/customers*` with an in-memory store as in `shell.spec.ts`, so a PATCH is seen by later GETs and survives a reload. Skip it under `E2E_BASE_URL`, like the shell spec. It covers:
    - (a) An admin searches a customer, opens the panel, edits the phone, sees the toast, reloads, and the new phone is still shown.
    - (b) `/customers/12` ends at `/customers?customer=12` with the panel open.
    - (c) A 409 on save shows the message under Nombre.
    - (d) `axe` is clean on the list and on the open panel, in light and in dark mode.
19. **Storybook.** Every new presentational component gets stories for each of its states: the table (loading, empty, filtered-empty, error, one row, many rows, long names) and the form (prefilled, each type's enabled fields, field errors, 409, saving). The cards list gets loading, empty, one card and several cards. They must pass the existing Storybook a11y run.
20. **Docs.**
    - `docs/FRONTEND.md`: describe the customers screen under "Users, roles, prices, inventory, customers" (route, URL params, panel form, the changed-fields PATCH, error placement), plus the pilot lessons for the next domains.
    - `docs/WEB.md`: remove the `/customers` HTML rows from "Routes" and the templates from "Templates", and note that the screen is Next.
    - `deploy/nginx/routes/README.md`: list `customers.conf`.
    - `CLAUDE.md`: `app/customers/` no longer has `routes.py`.
    - `docs/MIGRATION_PLAN.md`: mark customers as the first domain done in phase 4, if it tracks progress.
21. **PR description.** It includes a "Review checklist" section with the six points of `docs/FRONTEND.md`, "Mandatory review", each saying how it was verified. It lists the parity decisions (search now also matches the document number; Correo moves from the table to the panel; the intro paragraph is removed; save sends only changed fields; the "Sin datos" badge is kept) and every improvement with its reason (or "none"). It also has the pilot report.

## Acceptance criteria
1. `cd frontend && npx playwright test e2e/customers.spec.ts` passes. An admin searches, opens the panel, edits the phone, sees "Cliente guardado", and after `page.reload()` the new phone is still shown.
2. The same spec shows that visiting `/customers/12` lands on `/customers?customer=12` with a dialog open titled with customer 12's name. `frontend/next.config.ts` declares that redirect with `permanent: true`.
3. The same spec shows a 409 on save rendering the API message under the Nombre field, and `axe` reports no violations on the list and on the open panel in light and dark mode.
4. `app/web/templates/customers.html`, `app/web/templates/customer_detail.html` and `app/customers/routes.py` no longer exist. `grep -rn "customers\.customer\|url_for('customers" app` returns nothing, and a pytest case asserts Flask answers 404 to `GET /customers`.
5. A pytest case shows `landing_url({"customers.manage"})` returns `/customers`. `tests/web/test_declarations.py` asserts the declaration detail links to `/customers?customer=<id>` for admins.
6. `deploy/nginx/routes/customers.conf` exists with `location = /customers` and `location /customers/`, both `proxy_pass $front;` and neither setting `proxy_set_header`. `deploy/nginx/routes/README.md` lists it.
7. In `frontend/src/features/shell/nav.ts` the customers entry has `legacy: false`, and `frontend/test/shell-nav.test.ts` asserts it.
8. `frontend/src/features/customers/` exists with `api/` (exporting `customerKeys`, `useCustomers`, `useCustomer`, `useUpdateCustomer`), `components/`, `schemas.ts` and `index.ts`. `frontend/src/app/(app)/customers/` has `page.tsx`, `loading.tsx` and `error.tsx`.
9. A Vitest test shows that changing only the phone sends a PATCH body of exactly `{"phone": "<new>"}`. Another shows that after success, `customerKeys.lists()` is invalidated and `customerKeys.detail(id)` holds the response.
10. A Vitest test shows that changing the type from `CLIENTE` to `EMPRESA` disables and clears Propietario/Poseedor, Dirección, Barrio and Municipio. Changing it to `GESTOR` keeps the three address fields enabled and Propietario/Poseedor disabled.
11. A Vitest test shows that a 400 `invalid_fields` with `fields: {"type": "..."}` displays that message under Tipo de cliente.
12. Opening `/customers?customer=<unknown id>` (stubbed 404) shows "No encontramos este cliente" in the panel, not the error boundary. This is covered by a Vitest or Playwright test.
13. Every new presentational component has a `*.stories.tsx` next to it with the states listed in Requirement 19, and `npm run storybook:a11y` passes.
14. `docs/FRONTEND.md` has a customers-screen description, `docs/WEB.md` no longer lists the `/customers` HTML routes or templates, and `CLAUDE.md` no longer says `app/customers/` holds `routes.py`.
15. The PR description has a "Review checklist" section with six lines (one per point of the mandatory review, each with how it was verified), the parity decisions, the improvements list (or "none") and the pilot report.

## Out of scope
- Customer portal access management (phase 7).
- Creating or deleting customers: neither exists today.
- Any change to the customers API contract, `openapi.json` or `schema.d.ts`, unless the screen cannot work without one. If it truly needs one, regenerate both and record why in the PR.
- Server-side pagination or virtualization of the table.
- Migrating any other domain's screen, or flipping any other nav entry.
- Rewriting other copy in `ingest.html` or `declaration_detail.html` (e.g. the voseo "andá"). Only the hrefs change.
- Touching `factory/checks.sh`, `factory/config.json`, `docker-compose.yml` or `.github/workflows/*`.
- Showing the plate type on ownership-card plates: the API does not return it.

## Assumptions
- **The panel body is the edit form**, not a read view with an "Editar" toggle. This matches today's detail page and saves a click.
- **Columns follow the issue** (Correo moves to the panel). The "Sin datos" badge is kept because it flags the 191 backfilled customers with no data.
- **Empty values render as an empty cell.** Today's "—" placeholder breaks the no-em-dash rule.
- **The redirect lives in Next's `redirects()`**, not nginx. It then works in `next dev` for the Playwright criterion, and nginx only needs to send both paths to `$front`.
- **Declaration detail links go to `/customers?customer=<id>`**, not just `/customers` as intake wrote. They keep pointing at the exact customer, and the redirect would get there anyway.
- **The ownership-cards section shows for `CLIENTE` or whenever cards exist.** This is parity with today plus not hiding data the API returns.
- **The email format check is client-side only**, as today's `type=email`. The API does not validate email, and adding that would change the contract.
- **The screen stays `customers.manage` only**, although the API reads also accept `orders.capture`. This is parity: point-of-sale users don't get this screen today.
- **The 21st MCP tools were not available to the spec step.** The builder runs the Design-workflow searches and records 3 to 5 references in `build.md`.
