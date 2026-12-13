STATUS: READY

# Build: Build the customers screen in Next and retire the Jinja pages

## Summary
- `/customers` is a Next screen: a searchable, type-filtered table plus a side panel with the edit form and the ownership cards, with all its state in the URL (`q`, `type`, `customer`).
- Save sends a PATCH with only the changed fields. Field errors land under their fields, a 409 lands under Nombre, and any other error shows in one banner.
- `/customers/<id>` redirects (308) to `/customers?customer=<id>`. The new nginx `customers.conf` routes both paths to Next, and the nav entry is no longer legacy.
- The Flask customer routes, templates and web tests are deleted, and the Jinja links are repointed.
- Docs are updated with the screen and the pilot lessons. Draft PR #227.

## Design references
The 21st MCP tools were not available in this session: `searchTools("21st")` returned nothing, and no `mcp__21st__*` tool was exposed. So there are no 21st references. The design follows the existing shared components (`DataTable`, `FilterBar`, `SidePanel`) and `docs/FRONTEND.md`.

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

## Unproven
none
```

## Log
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
