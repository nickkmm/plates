STATUS: READY

# Build: Users screen in Next (/users) and a read-only roles list API

## Summary
- Adds `GET /api/roles` (name and label of every role, `users.manage`, `no-store`), with tests, `openapi.json` and the typed client.
- Builds `/users` in Next: a List / Index page with filters in the URL, a create panel and an edit panel (roles + Activo switch, password). Each API error shows under its field.
- Routes `/users` to Next in nginx, with 301s from `/usuarios`, `/usuarios/nuevo` and `/usuarios/<id>`. `/usuarios/roles/*` stays on Flask.
- Removes the Flask user routes, templates and `test_users.py`, repoints the other tests, moves `FormField` to `src/components/` and updates the docs.
- PR: https://github.com/nickkmm/plates/pull/239 (draft).

## Design plan (frontend-design)
- **References** (from the spec, 21st.dev, structure only): Users List Datatable (@shadcnstore) for the toolbar (search left, create right, role column); Members Table (@uvain) for the Role / Status filters and a quiet status pill; Team Members Data Table (@olewandowski1) for the count line and the right-aligned date; Role Permissions Picker (@cnippet-dev) for the stacked, full-row roles list; Switch (coss.com) for the labelled switch.
- **Colour**: only tokens. Page `background`, table and panel `card` with `border` hairlines (L1), `brand-yellow` only on the primary action of each surface ("Nuevo usuario", "Crear usuario", "Guardar cambios"). Status uses `success` / `neutral` tints, errors `danger`, and the switch is `foreground` when on so it reads in both themes.
- **Type**: the system stack. The h1 is the page title, h3 the panel form sections; body 14 px; dates use tabular figures.
- **Layout**:
```
Usuarios                                   [Roles y permisos] [Nuevo usuario]
Un usuario no se borra: se desactiva.
[Buscar usuario........] [Todos los roles v] [Todos v] [Limpiar filtros]
| Usuario | Roles                     | Estado     |      Creado |
| admin   | Administrador             | (o Activo) |  05/01/2026 |
2 usuarios
                      panel ->  | admin / Activo                |
                                | Roles y estado                |
                                | [ ] Administrador (full row)  |
                                | (o-) Activo  hint             |
                                |            [Guardar cambios]  |
                                | ----------------------------- |
                                | Cambiar contraseña  ...       |
```
  Left aligned. The table frame is the only container on the page.
- **Memorable element**: the roles list as one bordered, divided stack of full-row checkboxes. It is the one place where the admin decides what someone can do, and an error lands directly under it.
- **Review against the template tells**: no eyebrow labels, no middle-dot meta strings, no cards around the filters, no arrow suffixes. The panel's two forms are separated by a hairline rather than wrapped in two identical cards (my first draft had cards; I dropped them).

## Changes
- `app/auth/roles_api.py` (new), `app/auth/schemas.py` (`RoleOut`, `RoleList`), `app/web/app.py` (register and CSRF-exempt `roles_api_bp`, docstring), `openapi.json`, `frontend/src/lib/api/schema.d.ts`.
- `app/auth/admin_routes.py`: the four user routes and `_role_labels`, `_get_user_or_404` and `_render_edit` are deleted; the docstring covers only the roles screen; the blueprint is still named `users`.
- `app/web/templates/users.html` and `user_form.html` deleted; `roles.html` links back to `/users`; `app/web/navigation.py` has `("/users", "Usuarios", "users.manage", ())`.
- Docstrings: `app/auth/service.py`, `refresh_tokens.py`, `users_api.py`, `repository/roles.py`.
- `deploy/nginx/routes/users.conf` (new), `deploy/nginx/routes/README.md`.
- Tests: `tests/api/test_roles_api.py` (new); `test_openapi.py` (expects `/api/roles`); `test_users_api.py` (the two-role union at the next login); `test_auth_api.py` (drops `TestRevocationFromUsuarios` and `_admin_web_client`); `tests/web/test_role_admin.py`, `test_permissions.py`, `test_login.py` (plus an admin-nav test for `/users`) and `test_csrf.py` repointed; `tests/web/test_users.py` deleted; `tests/test_nginx_conf.py` gets `test_users_is_routed_to_next_and_the_old_urls_redirect`.
- Front end:
  - `src/components/form-field.tsx`: moved from inventory, with an optional `hint`, `hintIdOf`, `describedByOf` and a story.
  - `src/components/ui/switch.tsx`: a new shadcn Switch on `radix-ui`, with a story.
  - `src/features/users/`:
    - `api/`: `userKeys` plus `useUsers`, `useUser`, `useRoles`, `useCreateUser`, `useUpdateUser` and `useSetUserPassword`.
    - `schemas.ts`: the Zod schemas and the service.py messages, `roleLabelsText`, `filterUsers`, `userChanges` and `placeApiError`.
    - `components/`: `UsersScreen`, `UsersView`, `CreateUserPanel`, `UserPanel`, and the presentational `UserFilters`, `UsersTable`, `CreateUserForm`, `UserEditForm`, `UserPasswordForm`, `RoleCheckboxes` and `FormBanner`, with stories.
    - `hooks/use-debounced-search.ts`: a copy of the customers hook.
    - `index.ts`.
  - `src/app/(app)/users/`: `page.tsx`, `loading.tsx`, `error.tsx`.
  - `src/features/shell/nav.ts`: the `users` entry with `href: "/users"` and `legacy: false`, and `LANDING_ORDER`.
  - Tests: `test/shell-nav.test.ts` updated; `test/users-schema.test.ts`, `test/users.test.tsx` and `e2e/users.spec.ts` are new.
- Docs: `docs/FRONTEND.md` (the "Users (`/users`)" section; FormField in "Shared form components"; the third-copy note replaced), `docs/WEB.md` (the `/users` route row, the `/usuarios` user rows and template rows removed, "Roles endpoints", repointed prose), `docs/MIGRATION_PLAN.md`, `docs/README.md`.

## Acceptance criteria
1. [x] `GET /api/roles` returns 200 `{items:[{name,label}]}` in `list_roles` order with `no-store`, 401 without a token and 403 for production: `tests/api/test_roles_api.py`, 5 passed.
2. [x] `openapi.json` has `/api/roles` and `schema.d.ts` is in sync: `test_openapi.py` passed; `npm run gen:api:check` prints "src/lib/api/schema.d.ts matches openapi.json."
3. [x] An admin creates a user with two roles, the user signs in, and the sidebar shows the union: `npx playwright test e2e/users.spec.ts`, the test "a user created with two roles signs in and sees both roles' entries" passed (Tablero and Punto de venta shown, no Usuarios).
4. [x] Removing one's own Administrador role shows "No puedes quitarte el rol de administrador." under Roles: the e2e test "an admin who removes their own Administrador role sees why under Roles" passed. The message is the Roles group's accessible description, and the checkbox stays unticked.
5. [x] axe is clean on `/users` with a panel open, in light and dark: both e2e axe tests passed.
6. [x] Each API error lands on its field: `test/users-schema.test.ts` "placeApiError" checks every 400 key and every 409 code, and `users.test.tsx` shows `username_exists` under Usuario. The stories show each case (CreateUserForm 400 / 409, UserEditForm 409 x3 / 400, UserPasswordForm 400, RoleCheckboxes 409).
7. [x] Filters and the open panel live in the URL: the Vitest `filterUsers` tests and "applies the role and state filters from the URL" (`?role=production&active=true` → planta and cajero only), plus the e2e reload test for `?user=2` and `?user=new` and the e2e URL filter test.
8. [x] Usuario, Roles (labels sorted or "Sin roles"), Estado and Creado dd/mm/yyyy, never an internal name; the header has "Nuevo usuario", "Roles y permisos" → `/usuarios/roles` and the help line: `users.test.tsx` "lists every user..." passed; `grep -rn "se desactiva" frontend/src/features/users` → `users-view.tsx:58`.
9. [x] A user without `users.manage` gets "Sin permiso para esta pantalla": `users.test.tsx` "tells a user without users.manage they have no access" passed.
10. [x] The Flask user routes are gone and the roles pages still work:
    - The `grep -nE '"/usuarios"|/usuarios/nuevo|/usuarios/<int' app/auth/admin_routes.py` finds nothing.
    - `ls` of the two templates and `test_users.py` says "No such file".
    - `test_role_admin.py` and `test_roles.py` pass (in the full run).
    - `test_roles_page_links_back_to_users` asserts a 200 and the `href="/users"` link.
11. [x] `users.conf` has the four locations with `absolute_redirect off`, and no location matches `/usuarios/roles`: `test_users_is_routed_to_next_and_the_old_urls_redirect` passed.
12. [x] Both navs link "Usuarios" to `/users`: `nav.ts:62` `href: "/users"` with `legacy: false`; `navigation.py:45` `("/users", "Usuarios", "users.manage", ())`; `test_login.py` and `test_permissions.py` pass.
13. [x] Nothing still reaches the deleted endpoints: both greps from the criterion find nothing.
14. [x] `FormField` is in `frontend/src/components/form-field.tsx` with `form-field.stories.tsx`, and the inventory copy is gone (`ls`). The inventory tests pass in `npm run test -- --run`, and its stories pass `storybook:a11y`.
15. [x] Docs: FRONTEND.md:583 "### Users (`/users`)"; WEB.md documents `GET /api/roles` and has no `/usuarios` user rows; MIGRATION_PLAN.md:261 mentions #135; the nginx README lists `users.conf`.
16. [x] `npm run lint && npm run typecheck && npm run test -- --run && npm run build` all pass (234 tests; `/users` is in the build's route list).
17. [x] The PR body has "Review checklist" (the six points with their evidence), "Improvements over the issue and docs" and "Parity items dropped": https://github.com/nickkmm/plates/pull/239.

## Validation
- `factory/bin/gate 042-build-the-users-screen --quick <touched test files>`: PASS after adding `/api/roles` to `test_openapi.py`'s expected operations.
- `factory/bin/gate 042-build-the-users-screen --quick tests -n auto -q`: PASS (ruff, mypy, full pytest).
- `cd frontend && npm run lint && npm run typecheck && npm run test -- --run && npm run gen:api:check && npm run build`: PASS.
- `PORT=5520 npx playwright test e2e/shell.spec.ts e2e/inventory.spec.ts e2e/customers.spec.ts e2e/users.spec.ts`: 32 passed. `users.spec.ts` alone was re-run after the last change: 6 passed.
- `npm run build-storybook && STORYBOOK_PORT=5521 npm run storybook:a11y`: 459 passed.

## UX audit
```text
# UX audit
Scope: /users (frontend/src/features/users, app/(app)/users), components/form-field.tsx, components/ui/switch.tsx
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no banned aesthetics (no glass, gradients, eyebrows, dot-joined meta, arrows); status pills use the status tokens.
2 pass: create and edit are multi-field, so they use a slide-over (SidePanel); no modal.
3 n/a: no single-field rename (the username cannot be renamed).
4 n/a: no destructive action (users are deactivated, not deleted).
5 pass: verb-first buttons; errors are the API's non-blaming messages, with a recovery ("Reintentar", "Limpiar filtros").
6 pass: RHF mode onTouched (validates on first blur, re-validates on change after a blur or submit, so a correcting keystroke clears the message); submit is never disabled (the disabled "Crear usuario" while the roles load was removed).
7 pass (fixed): the Switch animated its background colour; now only the thumb's transform animates (150 ms, ease-out, motion-reduce:transition-none).
8 pass: Pattern 1, List / Index with a slide-over; matches the structure.
9 pass: scrollWidth = 375 at 375 px and 1280 at 1280 px, light and dark; the sidebar collapses to the menu at 375; the table scrolls inside its frame; hit targets: buttons h-11, checkbox rows min-h-11, switch hit area 44x64.
10 pass: the table has its L1 frame with hairlines and a resting row hover/cursor (DataTable); the search is labelled; the primary text is 14 px.

## Visual
Screenshots (scratchpad): users-list-{light,dark}-{375,1280}.png, users-edit-{light,dark}-{375,1280}.png, users-new-{light,dark}-1280.png, users-new-{light,dark}-375.png
60-30-10 estimate: about 65 % background/card, 30 % ink text and hairlines, under 5 % brand-yellow (one primary button per surface).
Glyph / paint issues: none. At 375 the next-dev "Cache disabled" indicator covers the bottom footer button; that is dev-only chrome, not in the build.

## Domain skills
anti-slop | pass | no decorative noise
colour-palette | pass | tokens only, one accent per surface, borders for elevation
typography | pass | one family, weights 400/500/600, tabular dates
spacing | pass | 4/8 rhythm (gap-2/3/4/6/8)
viewports | pass | no page overflow at 375; panel full-width on narrow
page-patterns | pass | Pattern 1 List / Index
forms | pass | blur-first, clickable submit, values kept on error, autocomplete new-password
labels | pass | every input has a visible label; Roles is a fieldset/legend; search has an aria label and a visible placeholder like customers
errors | pass | the API's Spanish messages; banner only for errors no field owns
verbs | pass | Nuevo usuario / Crear usuario / Guardar cambios / Cambiar contraseña / Reintentar / Limpiar filtros
keyboard | pass | Enter opens a row; the panel traps focus, Esc closes, focus returns (e2e asserts "Nuevo usuario" focused)
surfaces | pass | slide-over for multi-field work; no destructive action
loaders | pass | skeleton rows in the table frame and a skeleton block in the panel
empty-states | pass | "Sin usuarios todavía" + Nuevo usuario; filtered-zero + Limpiar filtros
motion | pass (after fix) | thumb transform only
transitions / reduced-motion | pass | SidePanel unchanged; switch honours motion-reduce
icon-buttons | n/a | no new icon-only buttons
defaults | pass | the create form starts empty; the edit form starts from the stored user

## Fixes applied
- The Switch's colour transition was removed (transform only, explicit 150 ms ease-out).
- The disabled "Crear usuario" while the roles load was removed.

## Unproven
- None of the hard rules. Contrast is covered by axe in light and dark on the page and on every story.
```

## Log
### Round 1
- Read the spec, CLAUDE.md and docs/FRONTEND.md; setup.status was 0.
- Backend: added the roles API and its tests, removed the Flask users screen and repointed its tests, and added the nginx route file and test. Behaviours only `test_users.py` covered now have homes: the two-role union is in `test_users_api.py`, the Flask nav entry in `test_login.py`, and the role labels in the front-end tests.
- Front end: built the feature in the customers layout. It has two connected panels (create and edit) behind the one `?user=` key, instead of one panel with two modes, to keep each file under ~150 lines; this is recorded in the PR as an improvement. FormField moved to `src/components/` and the Switch was added.
- `e2e/users.spec.ts` failed once under parallel load: the login form was submitted natively before hydration. The test now waits for the login page's `/api/auth/me` before typing, and the lesson is in FRONTEND.md.
- Ran the frontend-design plan, the forms and surfaces skills, and ux-audit with screenshots at 375 and 1280 in light and dark. Fixed the Switch's colour transition and a disabled submit.
- `next dev` added an upgrade block to `frontend/AGENTS.md`; I reverted it as unrelated to this job.
- Pushed 1a7e51b and opened draft PR #239.
