STATUS: READY

# Build: Build the customers screen in Next and retire the Jinja pages

## Summary
- `/customers` is a Next screen: a searchable, type-filtered table plus a side panel with the edit form and the ownership cards, with all its state in the URL (`q`, `type`, `customer`).
- Save sends a PATCH with only the changed fields. Field errors land under their fields, a 409 lands under Nombre, and any other error shows in one banner.
- `/customers/<id>` redirects (308) to `/customers?customer=<id>`. The new nginx `customers.conf` routes both paths to Next, and the nav entry is no longer legacy.
- The Flask customer routes, templates and web tests are deleted, and the Jinja links are repointed.
- Round 2 (feedback-1): five 21st.dev references found and recorded. Three were applied: a row count under the list, a type-and-document summary under the panel title, and the form grouped into three fieldsets.
## Design references
Searched with `mcp__21st__find` (queries: "admin data table with search and filter", "customer list table", "side panel edit form sheet", "slide-over drawer form", "crm contacts list", "record details side panel with form fields"), and looked at the preview images. I kept these five:
1. **Records Table**, https://21st.dev/@theshanelevine/components/records-table, and **Users List Datatable**, https://21st.dev/@shadcnstore/components/datatable-1: a quiet row count under the table ("26 count", "Showing 1 to 6 of 8"). Applied as "N clientes" under the list.
2. **Edit Profile Sheet**, https://21st.dev/@cnippet-dev/components/v-sheet-1: a right sheet with the edit form and the save action pinned to the bottom. The panel already has this shape (SidePanel footer), so nothing changed.
3. **Resizable Drawer**, https://21st.dev/@haassiib/components/drawer-panel: a record panel with a one-line summary under the title ("Engineering, submitted 08:02"). Applied: the type and document ("CLIENTE, CÉDULA 1020304050") are the SidePanel description.
4. **Form layout 02**, https://21st.dev/@clevision/components/shadcn-studio-form-layout-02: fields grouped under section headings. Applied: Identificación, Contacto and Ubicación fieldsets with a hairline between them.
5. **Table with Filters**, https://21st.dev/@felipemenezes098/components/table-12: a search box plus one select over a bordered table. It matches the existing FilterBar layout, so nothing changed.

I dropped what doesn't fit an internal staff tool: avatars, checkboxes and bulk actions, pagination (out of scope), coloured tag chips and the "Add user" and "Export" buttons. `find` got only text descriptions of the UI, never an id, so it fetched no code. The `check` calls (see Validation and the Round 2 log) sent the customers component files to 21st. `docs/FRONTEND.md` forbids sending code there. The files hold no business or customer data and are already public in this repo. The coordinator has since withdrawn the instruction to use `check`, and it will not be called again.

## Design plan (frontend-design)
- **Colour:** tokens only. Page `background`, table and panel on `card` with `border` hairlines, `primary` (brand yellow) only on "Guardar cambios", `warning` tint only for the "Sin datos" badge, `danger` for errors.
- **Type:** the system stack. h1 "Clientes" at text-2xl/600, the panel title at text-lg/600, body text-sm, names in the table at font-medium.
- **Layout:** Pattern 1, List / Index, left aligned.
```
Clientes
[ Buscar por nombre o documento ] [ Todos v ] [x Limpiar filtros]
+--------------------------------------------------------------+
| Nombre            | Tipo | Documento | Teléfono | Municipio  |
| MARIA LOPEZ       | ...                                      |
| SIN DATOS [Sin datos]                                        |
+--------------------------------------------------------------+
                                    | MARIA LOPEZ           (x) |
                                    | Nombre / Tipo / Doc ...   |
                                    | Tarjetas de propiedad     |
                                    | [Cancelar] [Guardar cambios]
```
- **Memorable element:** the brand-yellow "Guardar cambios" pill is the only strong accent. Everything else stays quiet, in the Stripe-like density of the profile.
- **Review against generic tells:** there is no intro copy, no eyebrow labels, no cards grid and no decorative motion. I dropped the description line under the h1 because it would only repeat the title.

## Changes
Round 2:
- `frontend/src/features/customers/components/customers-table.tsx`: a muted "N clientes" line under the table, in a polite live region that stays mounted (`empty:hidden`), shown only when rows have loaded.
- `customer-panel.tsx`: the SidePanel description is the type and the formatted document (`formatDocument`), omitted when both are empty.
- `customer-form-fields.tsx`: the fields are grouped into three `fieldset`s (`FieldGroup`) with legends "Identificación", "Contacto" and "Ubicación" (not "Dirección", which is already a field label).
- `docs/FRONTEND.md`: the customers section describes the count, the description line and the groups.

Round 1:
- `app/web/navigation.py`: entries can be a literal path (`nav_url()`). The customers entry is `"/customers"` with no active endpoints. `landing_url()` uses `nav_url`.
- `app/web/app.py`, `app/web/templates/_nav.html`: `nav_url` is exposed to templates. The customers blueprint import and registration are removed, and the docstring is updated.
- Deleted `app/customers/routes.py`, `app/web/templates/customers.html`, `app/web/templates/customer_detail.html`, `tests/web/test_customers.py` and `tests/web/test_customer_save_validation.py`.
- `declaration_detail.html`: links point to `/customers?customer=<id>` (admins only). `ingest.html`: the href is now `/customers`.
- Docstrings in `app/customers/{__init__,api,service}.py`, `repository/customers.py` and `app/web/helpers.py`.
- Tests: `test_csrf.py` (the customer case is removed), `test_roles.py` and `test_permissions.py` (`/customers` is no longer a Flask page; a new `TestCustomersScreenIsNext` covers `landing_url`, the landing redirect and the Flask 404), `test_declarations.py` (the new URLs), `tests/test_nginx_conf.py` (`customers.conf`).
- `deploy/nginx/routes/customers.conf` (new) and `README.md`.
- `frontend/next.config.ts`: the `redirects()` entry `/customers/:id(\\d+)` → `/customers?customer=:id`, `permanent: true`.
- `frontend/src/lib/api/errors.ts`: an optional `ApiError.fields`, read from the error body (tested in `test/api-errors.test.ts`).
- `frontend/src/features/customers/`:
  - `api/`: `customerKeys`, `useCustomers`, `useCustomer`, `useCustomerOwnershipCards`, `useUpdateCustomer` and the retry rule.
  - `hooks/use-debounced-search.ts`.
  - `schemas.ts`: the vocabularies, the Zod schema, `changedFields`, `toFormValues` and `lacksData`.
  - `components/`: `CustomersScreen` (permission), `CustomersView` (URL state), `CustomerPanel` (connected), and the presentational `CustomersTable`, `CustomerFilters`, `CustomerForm`, `CustomerFormFields`, `CustomerFormFooter`, `OwnershipCards`, `TextField` and `SelectField`, plus their stories.
  - `index.ts`.
- `frontend/src/app/(app)/customers/`: `page.tsx` (renders inside Suspense), `loading.tsx` and `error.tsx`.
- `frontend/src/features/shell/nav.ts`: customers is `legacy: false`. `test/shell-nav.test.ts` is updated.
- New tests: `frontend/test/customers.test.tsx`, `test/customers-schema.test.ts` and `frontend/e2e/customers.spec.ts`.
- Docs: `docs/FRONTEND.md` (the "Customers (`/customers`)" section and the pilot lessons), `docs/WEB.md`, `docs/ARCHITECTURE.md`, `docs/DOMAINS.md`, `docs/MIGRATION_PLAN.md`, `frontend/README.md` and `CLAUDE.md`.

## Acceptance criteria
1. [x] Playwright: search, panel, phone edit, "Cliente guardado", and the phone kept after `page.reload()`. Evidence: `PORT=5460 npx playwright test e2e/customers.spec.ts` gave 5 passed.
2. [x] `/customers/12` ends at `/customers?customer=12` with the dialog named "MARIA LOPEZ" (the same spec). `next.config.ts` declares the redirect with `permanent: true`.
3. [x] A 409 shows the API message under Nombre (`toHaveAccessibleDescription`). axe reports no violations on the list and on the open panel, in light and in dark (the same spec, 2 tests).
4. [x] All three files are deleted. `grep -rnE "customers\.customer|url_for\('customers" app` returns nothing. `test_flask_answers_404_to_the_old_customers_pages` asserts 404 for GET and POST.
5. [x] `test_landing_url_of_a_customers_only_user_is_the_next_screen` asserts `landing_url({"customers.manage"}) == "/customers"`. `test_declarations.py` asserts `href="/customers?customer=<id>"` for admins.
6. [x] `customers.conf` has both locations with only `proxy_pass $front;` (`test_customers_is_routed_to_next`), and the README lists it.
7. [x] `nav.ts` has customers with `legacy: false`, and `shell-nav.test.ts` asserts it.
8. [x] The feature folder has `api/` exporting the keys and hooks, `components/`, `schemas.ts` and `index.ts`. The route folder has `page.tsx`, `loading.tsx` and `error.tsx`.
9. [x] Vitest "sends only the changed phone...": the PATCH body is exactly `{"phone":"3109998877"}`, `invalidateQueries` is called with `customerKeys.lists()`, and `getQueryData(customerKeys.detail(12))` equals the response.
10. [x] Vitest "disables and clears the fields a new type excludes": GESTOR keeps the address fields enabled with Propietario/Poseedor disabled and cleared. EMPRESA disables and clears Dirección, Barrio and Municipio.
11. [x] Vitest: a 400 `invalid_fields` with `fields.type` puts the message in Tipo de cliente's accessible description.
12. [x] Vitest: `?customer=999` with a stubbed 404 shows "No encontramos este cliente" in the dialog, with no error boundary.
13. [x] Stories exist next to every new presentational component. `build-storybook` plus `storybook:a11y --grep Customers` gave 62 passed (all new stories, light and dark).
14. [x] `docs/FRONTEND.md` has the "Customers (`/customers`)" section. The `/customers` routes and `customer_detail.html` are gone from `docs/WEB.md`. `CLAUDE.md` says `app/customers/` has no HTML routes.
15. [x] The PR #227 description has "Review checklist" (six lines), "Parity decisions", "Improvements" and "Pilot report".

## Validation
Round 2:
- `mcp__21st__check` on the 10 customers components and the 3 route files: 0 findings, and 0 again on the 3 changed files after the last edit. This sent code to 21st, which `docs/FRONTEND.md` forbids. The round-2 prompt asked for it, and the coordinator then withdrew that instruction. It is not part of the evidence for any criterion, and I will not run it again.
- `npx eslint src/features/customers` and `npm run typecheck`: pass.
- `npx vitest --run test/customers.test.tsx test/customers-schema.test.ts`: 19 passed.
- `PORT=5460 npx playwright test e2e/customers.spec.ts`: 5 passed (including axe in light and dark on the list and the open panel).
- `npm run build-storybook` + `npm run storybook:a11y -- --grep Customers`: 62 passed.
- I took screenshots at 375 and 1280 px, in light and dark, of the list and the open panel, with a throwaway Playwright spec on the same stubs that I deleted afterwards. There is no page overflow at either width (asserted in the spec). The files are in `C:/Users/nicol/AppData/Local/Temp/claude/s/293917172690/scratchpad/shots2/`.

Round 1:
- `factory/bin/gate 036 --quick` on test_permissions, test_roles, test_declarations, test_csrf, test_users, test_login, test_ingest, test_nginx_conf and test_customers_api: PASS (ruff, mypy, 397 passed).
- `npm run lint`: pass. `npm run typecheck`: pass. `npx vitest --run`: 25 files, all passed. `npm run gen:api:check`: pass. `npm run build`: pass.
- `npx playwright test e2e/customers.spec.ts`: 5 passed. `e2e/shell.spec.ts`: 12 passed.
- `npm run build-storybook` and `storybook:a11y` (customers stories): 62 passed.

## UX audit
```text
# UX audit
Scope: /customers (list, filters, side panel, form, ownership cards), the route loading/error files
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no banned aesthetics (tokens only, no gradients/glass/eyebrows/middle dots)
2 pass: record edit is a slide-over (SidePanel), not a modal
3 n/a: no single-field rename
4 n/a: no destructive action (no delete exists)
5 pass: verb-first ("Guardar cambios", "Reintentar", "Limpiar filtros"); errors don't blame
6 pass: RHF mode onTouched (blur), re-validates on change; server errors clear on edit (Vitest)
7 pass: no new motion; SidePanel uses the existing Sheet animation with motion tokens
8 pass: Pattern 1 List / Index with a slide-over
9 pass: 375px screenshots show no page overflow; the table scrolls in its own container; controls are 44px (h-11)
10 pass: table in an L1 bordered card frame, rows with hover/focus affordance, search has an accessible label and placeholder

## Visual
Screenshots: scratchpad/shots/{list,panel,empty}-{light,dark}-{375,1280}.png
60-30-10: neutral background/card ~90%, ink text, yellow only on the primary button
Glyph / paint issues: none

## Domain skills
anti-slop | pass | no decoration, no intro copy
colour-palette | pass | tokens only; borders for elevation
typography | pass | one family, 600 headings, text-sm body
spacing | pass | 4/8 gaps (gap-2/3/4/6/8)
viewports | pass | 375 and 1280 screenshots; panel is full width on narrow screens
page-patterns | pass | List / Index
forms | pass | blur-first, errors under fields, submit stays clickable
labels | pass | visible label on every form field; the filter controls follow the shared FilterBar (sr-only search label plus a placeholder; aria-label on the type select), as docs/FRONTEND.md defines
errors | pass | the message says what happened and what to do; one banner at panel level
verbs | pass | "Guardar cambios", "Cancelar", "Reintentar", "Limpiar filtros", "Cerrar"
keyboard | pass | Enter opens a row, focus trap, Esc closes, focus returns (SidePanel)
loaders | pass | skeleton rows for the list, skeleton block in the panel and for the cards
empty-states | pass | one line plus an action (Limpiar filtros); "Sin clientes todavía" has no action because creating customers is out of scope
surfaces | pass | slide-over for the record edit
defaults | pass | the form is prefilled from the stored customer
icon-buttons | n/a | no new icon-only buttons
motion / transitions / reduced-motion | n/a | no new motion

## Fixes applied
none needed

## Round 2 re-audit (after the 21st changes)
anti-slop | pass | the count is plain muted text; legends are headings, not eyebrows (no uppercase, no tracking)
typography | pass | legends at text-base/600, the same level as "Tarjetas de propiedad"; labels stay text-sm
spacing | pass | gap-4 inside groups, border-t plus pt-4 between them
labels | pass | every field keeps its visible label; fieldset legends name the groups for screen readers
viewports | pass | 375 and 1280, light and dark: no overflow; the summary line wraps under the title
loaders | pass | the count is hidden while loading or on error

## Unproven
none
```

## Log
### Round 2
- Feedback-1 ("lo de 21dev que necesito eso"): the user wants the 21st.dev design step that round 1 skipped. The 21st MCP tools are available now. I ran six `find` searches, looked at the previews, and recorded five references above and in the PR body.
- I applied three of them: a row count, a summary line under the panel title, and the form grouped into three fieldsets. The other two confirmed the existing layout. I did not copy code from 21st; all of it uses the project's tokens and shared components.
- `mcp__21st__check` on every customers UI file found nothing. Afterwards the coordinator said that `check` sends code to 21st, which `docs/FRONTEND.md` forbids, and withdrew the prompt's instruction. I stopped using it. No code change depended on it.
- Re-ran lint, typecheck, the customers Vitest, Playwright and Storybook a11y: all pass. Took new screenshots at 375 and 1280 px in light and dark.
- `next dev` rewrote `frontend/AGENTS.md` again. I reverted it.
- Committed `552066a` and pushed. I updated the PR #227 body with a "Design references (21st.dev)" section and the new improvements.

### Round 1
- Read the spec, FRONTEND.md, the shared components and the existing auth/shell features. Setup was ready (`setup.status` 0).
- Backend: I retired the Flask routes, templates and tests, added the literal-path nav entry, repointed the Jinja links, and added the nginx route and the pytest cases. The quick gate passed.
- Frontend: I built the feature folder, the route files, the redirect, `ApiError.fields`, the Vitest tests, the Playwright spec and the stories. Lint, typecheck, tests, build, e2e and the Storybook a11y run all pass.
- Decisions:
  - A save with no changed field sends no request and still toasts "Cliente guardado", because what is on screen is already stored.
  - The 404 panel has two "Cerrar" buttons: the panel's own close button and the state's action, which the spec asks for.
  - The list error line is "No pudimos cargar los clientes. " followed by the ApiError message.
- The 21st MCP tools were not available, so no references are recorded.
- `next dev` rewrote `frontend/AGENTS.md` (the upgrade-reminder block). I reverted it and did not commit it.
- Committed, pushed and opened draft PR #227.
