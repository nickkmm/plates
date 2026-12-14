# Roles screen in Next.js at /users/roles

> Issue #137: Build the roles screen in Next and finish the auth admin migration

## Summary
- Spec for a Next.js `/users/roles` screen, following intake's Scope. It is a List / Index page whose create and edit forms open in a `SidePanel` (`?role=new` / `?role=<name>`), built on the merged roles API (`app/auth/roles_api.py`).
- `GET /api/roles` gains three new fields (`is_system`, `user_count`, `permission_count`), so the table can show its columns without one request per row. Existing fields don't change.
- Permissions are grouped on the client by the code's prefix, using the same four groups as the sidebar. The API and the catalog stay as they are.
- Routing: `deploy/nginx/routes/roles.conf` sends `/users/roles` to Next and answers the old `/usuarios/roles*` URLs with 301s. The screen is reached from the `/users` header link, and no new nav entry is added.
- The Flask screen is deleted: `app/auth/admin_routes.py`, `roles.html`, `role_form.html`, their web tests and every doc that describes them.

## Context

**API (already merged, #136).** `app/auth/roles_api.py` provides `GET/POST /api/roles`, `GET/PATCH/DELETE /api/roles/<name>` and `GET /api/permissions`, all behind `users.manage`.
- `GET /api/roles` returns `RoleList` of `RoleOut {name, label}` (`app/auth/schemas.py`), with system roles first, then by label.
- The detail is `RoleDetail {name, label, is_system, user_count, permissions}`. For `admin` it lists every code.
- `RoleRecord` (`app/auth/repository/roles.py`) already carries `is_system`, `permissions` and `user_count` for every row of `repository.list_roles`.
- Errors:
  - `400 invalid_fields`: `label` "Escribe el nombre del rol." (empty or over 60 chars), "No se puede cambiar el nombre de un rol del sistema."; `permissions` "Marca al menos un permiso." / "Elige un permiso válido."
  - `400 invalid_body`
  - `409`: `role_label_exists` "Ya existe un rol con ese nombre.", `admin_role_read_only`, `system_role` "No se puede eliminar un rol del sistema.", `role_in_use` "No se puede eliminar un rol con usuarios asignados."
  - `403`, `404`
- A PATCH that changes the permission set revokes the holders' refresh tokens (`docs/WEB.md`, around line 349).

The service constants are in `app/auth/service.py` (`MSG_*`, `ROLE_LABEL_MAX_LENGTH`). Tests are in `tests/api/test_roles_api.py`.

**Flask screen being replaced.**
- `app/auth/admin_routes.py` (blueprint `users`, registered in `app/web/app.py` around line 88/195, and listed in its docstring around line 21).
- Templates `app/web/templates/roles.html` and `role_form.html`. Their parity behaviour:
  - Table: Rol (label, with "(del sistema)"), Permisos ("Todos" for admin, otherwise a count), Usuarios (count), Editar.
  - Buttons "Nuevo rol" and "← Volver a Usuarios".
  - Form: "Nombre del rol" (disabled on system roles, with the hint "El nombre de un rol del sistema no se cambia."), plus one checkbox per catalog permission.
  - Admin is read-only: "El rol Administrador siempre tiene todos los permisos y no se puede editar.", every box ticked and disabled, no save button.
  - "Crear rol" / "Guardar cambios".
  - "Eliminar rol" with a confirm, only on custom roles.
  - Notices "Rol creado." / "Cambios guardados." / "Rol eliminado.".
- Web tests: `tests/web/test_role_admin.py`, the role cases in `tests/web/test_csrf.py` (around line 229) and in `tests/web/test_permissions.py` (lines around 145, 171-181, 205).

**Front-end pattern to copy: the users screen (#135).**
- `frontend/src/app/(app)/users/`: `page.tsx` with Suspense, `loading.tsx`, `error.tsx`.
- `frontend/src/features/users/`:
  - `api/user-keys.ts` with the query-key factory, plus one hook per call.
  - `components/users-screen.tsx`: the `usePermission` gate with "Sin permiso para esta pantalla".
  - `users-view.tsx`: `nuqs` URL state, with the last opened panel kept mounted while it closes.
  - `users-table.tsx` (`DataTable`), `user-panel.tsx` / `create-user-panel.tsx` (`SidePanel`), `role-checkboxes.tsx` (a fieldset of full-row checkboxes), `form-banner.tsx`.
  - `schemas.ts`: Zod, the message constants and `placeApiError`.
  - Stories next to each component.
- The `/users` header links to the Flask screen with a plain `<a href="/usuarios/roles">Roles y permisos</a>` (`users-view.tsx` line 64), asserted in `frontend/test/users.test.tsx` line 106.
- `useRoles` (`features/users/api/use-roles.ts`) caches the list under `userKeys.roles()`.
- The `Role` type is `components["schemas"]["RoleOut"]` (`features/users/schemas.ts`).

**Shared components:**
- `src/components/confirm-dialog.tsx` (`ConfirmDialog`: title, description, confirmLabel, loading)
- `side-panel.tsx`
- `data-table/`
- `page-header.tsx`
- `status-badge.tsx` (tones)
- `empty-state.tsx`
- `form-field.tsx`
- `skeleton-variants.tsx`
- `toast.ts` (`toastSuccess`)
- `ui/checkbox.tsx`

**Feature boundaries.** `eslint-plugin-boundaries` (`frontend/eslint.config.mjs`) allows a feature to import another feature only through its `index.ts`. `userKeys` is already exported from `@/features/users`.

**Nav.** `frontend/src/features/shell/nav.ts` has no roles entry. The "Usuarios" entry (`/users`) uses `isActiveHref`, so it stays highlighted on `/users/roles`.

**nginx.**
- `deploy/nginx/routes/users.conf` matches `= /users`, `= /usuarios`, `= /usuarios/nuevo` and `~ ^/usuarios/(\d+)$`, all with `absolute_redirect off`. Its header comment says `/usuarios/roles` stays with Flask.
- `deploy/nginx/routes/README.md` lists each route file.

**E2E.** `frontend/e2e/users.spec.ts` stubs `/api/auth/*`, `/api/users` and `/api/roles` with an in-memory store. Each role maps to permissions, and `/me` returns the union. It runs axe in light and dark mode, and it is skipped when `E2E_BASE_URL` is set.

**Docs that describe the old screen:**
- `docs/WEB.md`: lines ~14-16, the route rows 58-61, ~106, ~353, ~526, the template rows 677-678.
- `docs/FRONTEND.md`: the "Users (`/users`)" section around line 583, plus a new section.
- `docs/MIGRATION_PLAN.md`: lines ~93 and ~264.
- `docs/README.md` line 6.
- `README.md` line 59.
- `deploy/nginx/routes/README.md` and `users.conf` comment.
- Docstrings in `app/auth/roles_api.py`, `app/auth/service.py`, `app/auth/repository/roles.py`, `app/web/app.py` and `tests/api/test_roles_api.py`.

**Design references (21st.dev, layout and interaction ideas only, never code):**
1. Role Permissions Picker, https://21st.dev/@cnippet-dev/components/role-permissions-picker: full-row, bordered permission options, each with its label. Reference for the permission rows in the panel.
2. Select All Checkbox, https://21st.dev/@cnippet-dev/components/v-checkbox-7: a group header above its checkboxes with a hairline divider. Reference for one group heading (legend) per permission group. Its "select all" is not adopted.
3. Checkbox (group of checkboxes, Origin UI), https://21st.dev/@originui/components/checkbox: plain, compact checkbox-and-label rows. Reference for the density and alignment of the checkbox rows.
4. Members Table, https://21st.dev/@uvain/components/members-table: an admin list with a muted badge next to the name and right-aligned counts. Reference for the table row (label plus "Del sistema" badge, counts aligned right).
5. Manage Access Component, https://21st.dev/@ravikatiyar162/components/manage-access-component: an access editor that shows read-only and locked entries inline with their reason. Reference for showing the admin role and disabled delete with their reason in place.

## Requirements

**API (additive only)**
1. `RoleOut` in `app/auth/schemas.py` gains `is_system: bool`, `user_count: int` (users holding the role, active or not) and `permission_count: int` (stored codes; for `admin`, the size of the catalog). `list_roles` in `app/auth/roles_api.py` fills them from `RoleRecord`. `name`, `label` and the order don't change, and no other endpoint changes.
2. `openapi.json` is regenerated (`python -m app.openapi_export`), then `frontend/src/lib/api/schema.d.ts` (`npm run gen:api`). Any typed `Role` fixtures in the users tests and stories get the new fields.
3. `tests/api/test_roles_api.py` asserts the three new list fields:
   - a custom role with two permissions and one user reads `is_system: false, user_count: 1, permission_count: 2`
   - `admin` reads `is_system: true` and `permission_count` equal to the catalog size

**Screen**

4. **Page pattern: Pattern 1, List / Index**, with create and edit in a `SidePanel`, the same pattern as `/users`.
   - Route: `frontend/src/app/(app)/users/roles/` with a thin `page.tsx` (metadata title "Roles y permisos", Suspense around the screen), a skeleton `loading.tsx` and an `error.tsx` ("No pudimos cargar los roles" + "Reintentar"), following the users route files.
   - Feature: a new `frontend/src/features/roles/` with `api/` (a `roleKeys` factory plus hooks for list, detail, permissions, create, update, delete), `components/`, `schemas.ts` (Zod, messages, grouping, error placement) and `index.ts`.
   - It imports from `@/features/users` only through that feature's `index.ts`.
   - Components are one per file and under ~150 lines. Each either fetches through a hook or renders props, not both.
5. **Access.** The screen requires `users.manage` via `usePermission`. Without it, it shows `StatusMessage` "Sin permiso para esta pantalla" with a message in the users-screen style.
6. **Header.** `PageHeader` "Roles y permisos" with the one-line description "Un usuario tiene los permisos de todos sus roles.". Actions:
   - a secondary next/link "Usuarios" to `/users`
   - the primary "Nuevo rol", which opens `?role=new`
7. **Table.** A `DataTable` in the API's order with these columns:
   - **Rol**: the label, wrapping anywhere, followed by a `StatusBadge` "Del sistema" in a neutral tone when `is_system`.
   - **Permisos**: "Todos" for `admin`, otherwise "1 permiso" / "N permisos".
   - **Usuarios**: the count, right-aligned.

   The internal role name is never shown. A row click or Enter opens `?role=<name>`. A polite live line counts the rows ("1 rol" / "N roles").

   Loading shows skeleton rows inside the table frame. An error shows its message with "Reintentar". The empty state (only reachable with a stub) is "Sin roles todavía" with "Nuevo rol".
8. **URL state** (`nuqs`): `role` is `new` for the create panel, any other non-empty value is a role name for the edit panel, and empty means no panel. The last opened panel stays mounted while it closes, as in `users-view.tsx`. An unknown name (404) shows "No encontramos este rol" with "Cerrar".
9. **Permission groups.** A pure function in `features/roles/schemas.ts` groups the `/api/permissions` catalog by the code prefix (before the first `.`). The groups follow the sidebar's groups, in this order:
   - "Ventas": `orders`, `records`, `duplicates`, `customers`
   - "Producción": `production`, `inventory`
   - "Declaraciones": `declarations`
   - "Administración": `pricing`, `cash_summary`, `users`
   - "Otros": any unknown prefix, placed last

   Within a group, the catalog order is kept. Each group is a `fieldset` with a `legend` and full-row checkboxes showing the permission label (never the code). Empty groups are not rendered.
10. **Create panel** ("Nuevo rol"):
    - Fields: "Nombre del rol" (trimmed, 1 to 60 characters) and the grouped permissions (at least one).
    - React Hook Form + Zod validate on blur and on submit, using `app/auth/service.py`'s messages as constants ("Escribe el nombre del rol.", "Marca al menos un permiso.").
    - "Crear rol" sends `POST /api/roles`. On 201: the toast "Rol creado", the panel closes, the list is invalidated, and focus returns to "Nuevo rol".
11. **Edit panel** (`?role=<name>`), titled with the label:
    - **Custom role**: label and permissions are editable. "Guardar cambios" sends a `PATCH` with only the changed keys. If nothing changed, the toast appears without a request. On 200, the response goes into the detail cache, the list is invalidated, the form resets to it, the toast "Cambios guardados" appears and the panel stays open.
    - **System role other than `admin`**: the label is shown disabled, with the hint "El nombre de un rol del sistema no se cambia.", and only `permissions` is ever sent.
    - **`admin`**: read-only. The line "El rol Administrador siempre tiene todos los permisos y no se puede editar." is shown, every checkbox is ticked and disabled, and there is no save or delete button.
12. **Delete** (edit panel, every role except `admin`): the button "Eliminar rol" (destructive).
    - Disabled for system roles, with the visible reason "No se puede eliminar un rol del sistema." linked by `aria-describedby`.
    - Disabled for roles with users, with the reason "No se puede eliminar: 1 usuario tiene este rol." / "No se puede eliminar: N usuarios tienen este rol.".
    - Otherwise it opens `ConfirmDialog`:
      - title "Eliminar el rol <label>"
      - description stating how many users would lose it: "Ningún usuario tiene este rol. No se puede deshacer."
      - confirm "Eliminar rol"
      - `loading` while the request runs
    - On 204: the toast "Rol eliminado", the dialog and the panel close, the list is invalidated and the detail is removed from the cache.
    - A `409` (for example `role_in_use` after a race), `403` or network error closes the dialog and shows the message in the panel's banner.
13. **Error placement.** One `placeRoleApiError` function in `features/roles/schemas.ts` places each API error:
    - `400 invalid_fields` goes under its field (`label` or the permissions fieldset).
    - `409 role_label_exists` goes under "Nombre del rol".
    - Everything else (`admin_role_read_only`, `system_role`, `role_in_use`, `invalid_body`, `403`, `404`, network) goes in one top banner of that form.

    Typed values stay. Editing a field clears its message.
14. **Shared banner.** `features/users/components/form-banner.tsx` moves to `frontend/src/components/form-banner.tsx` (with a story), and both features import it from there.
15. **Cache coherence with /users.** Every successful create, update or delete also invalidates `userKeys.roles()` (imported from `@/features/users`), so the `/users` checkboxes and filter see the change.
16. **UI and copy rules.** Only design tokens are used, and the screen works in light and dark mode. The copy follows `docs/FRONTEND.md`, "Writing the interface": "tú", sentence case, real plurals, no exclamation marks or em dashes, verb + object buttons.
17. **Entry point.** In `users-view.tsx`, the "Roles y permisos" header action becomes a `next/link` to `/users/roles`, and the eslint-disable comment and the Flask note are dropped. `frontend/test/users.test.tsx` asserts the new href. No new entry is added to `nav.ts`, and "Usuarios" stays active on `/users/roles`.

**Routing and removal**

18. Add `deploy/nginx/routes/roles.conf` following `users.conf`, each redirect with `absolute_redirect off`:
    - `location = /users/roles { proxy_pass $front; }`
    - `location = /usuarios/roles` → 301 `/users/roles`
    - `location = /usuarios/roles/nuevo` → 301 `/users/roles?role=new`
    - `location ~ ^/usuarios/roles/([A-Za-z0-9_]+)$` → 301 `/users/roles?role=$1`

    No `proxy_set_header`. Update the `users.conf` header comment, which must no longer say `/usuarios/roles` stays with Flask.
19. Delete:
    - `app/auth/admin_routes.py`, its import and `register_blueprint` in `app/web/app.py`, and its lines in that docstring
    - `app/web/templates/roles.html` and `role_form.html`
    - `tests/web/test_role_admin.py`
    - the `/usuarios/roles*` cases in `tests/web/test_csrf.py` and `tests/web/test_permissions.py` (drop the paths from their loops, and drop tests that only cover the roles screen)

    No `url_for('users.*')` may remain anywhere.

**Tests**

20. **Vitest** (`frontend/test/roles-schema.test.ts`, `frontend/test/roles.test.tsx`) covers:
    - the grouping function (including the "Otros" fallback)
    - `placeRoleApiError`
    - the table (badge, "Todos", plurals)
    - the admin read-only panel
    - the system-role disabled label and delete reason
    - the role-with-users delete reason
    - create and edit success
    - a 409 under the label
21. **Storybook** stories for each new component, in every state: loading, empty, error, one row and many rows, long label, admin, system, custom with users, custom without users, field error, banner.
22. **Playwright** `frontend/e2e/roles.spec.ts` uses the same stubbing approach as `users.spec.ts`. Its stub must serve `/api/roles` (list and detail, POST, PATCH, DELETE), `/api/permissions`, `/api/users` and `/api/auth/*`, with `/me` computing permissions from the store's roles. It covers:
    - (a) an admin creates "Bodega" with "Gestionar inventario" (`inventory.manage`), assigns it to a user in `/users`, signs in as that user, and the sidebar shows "Inventario"
    - (b) on a role with users, "Eliminar rol" is disabled and its reason is visible
    - (c) axe has no violations on `/users/roles` with the panel open, in light and dark mode

**Docs**

23. Update:
    - `docs/FRONTEND.md`: add a "Roles (`/users/roles`)" section in the style of "Users", and fix the Users section's "still the Flask screen" text and link description.
    - `docs/WEB.md`: remove the four route rows and two template rows. Fix the mentions at ~14-16, ~106, ~353 (the Flask no-revoke sentence goes) and ~526. Document the new list fields under "Roles endpoints".
    - `docs/MIGRATION_PLAN.md`: phase 4 item 4 is done, and the mapping row moves to `/users/roles`.
    - `docs/README.md` and `README.md`: `/users/roles`.
    - `deploy/nginx/routes/README.md`: add a `roles.conf` bullet and fix the `users.conf` bullet.
    - The docstrings in `app/auth/roles_api.py`, `app/auth/service.py`, `app/auth/repository/roles.py` and `tests/api/test_roles_api.py`, which must no longer point to `admin_routes.py` or `/usuarios/roles`.
24. **PR description.** It has a "Review checklist" section with the six points from `docs/FRONTEND.md`, "Mandatory review before and while building each screen", each with how it was verified. It lists each improvement over the issue, docs and prototype with its reason (or says there were none), and records the parity decisions below.

## Acceptance criteria
1. `test -f app/auth/admin_routes.py || echo gone` prints `gone`. Neither `app/web/templates/roles.html`, `app/web/templates/role_form.html` nor `tests/web/test_role_admin.py` exists.
2. `rg -n "admin_routes|url_for\('users\.|usuarios/roles" app tests frontend/src frontend/test docs/WEB.md docs/FRONTEND.md README.md docs/README.md` finds no reference to the old screen. Mentions of the old URL as a redirect source in the docs are allowed.
3. `deploy/nginx/routes/roles.conf` exists. It has `location = /users/roles` with `proxy_pass $front;` and 301s with `absolute_redirect off` for `/usuarios/roles` → `/users/roles`, `/usuarios/roles/nuevo` → `/users/roles?role=new` and `/usuarios/roles/<name>` → `/users/roles?role=<name>`. It has no `proxy_set_header`.
4. `pytest tests/api/test_roles_api.py` passes and includes a test asserting `is_system`, `user_count` and `permission_count` on `GET /api/roles` items. `openapi.json`'s `RoleOut` has those three properties. `npm run gen:api:check` passes in `frontend/`.
5. `cd frontend && npx playwright test e2e/roles.spec.ts` passes. It covers creating "Bodega" with `inventory.manage`, assigning it in `/users`, and that user then seeing "Inventario". It also covers delete being disabled with a visible reason on a role with users, and axe being clean in light and dark mode.
6. `cd frontend && npm run test -- --run` passes and includes `frontend/test/roles.test.tsx` and `frontend/test/roles-schema.test.ts`. These cover:
   - the grouping (with the "Otros" fallback)
   - error placement
   - the admin read-only panel (no "Guardar cambios", all checkboxes checked and disabled)
   - the disabled delete reasons
7. Running the app (see CLAUDE.md, "Checking a page", and `frontend/README.md` for `npm run dev`), `/users/roles` as an admin shows:
   - the table Rol / Permisos / Usuarios, with "Del sistema" badges and "Todos" on Administrador
   - "Nuevo rol" opening `?role=new`
   - a row click opening `?role=<name>`, with the permissions grouped under "Ventas", "Producción", "Declaraciones" and "Administración"

   A user without `users.manage` sees "Sin permiso para esta pantalla".
8. On `/users`, "Roles y permisos" is a link to `/users/roles` (asserted in `frontend/test/users.test.tsx`).
9. Each new component in `frontend/src/features/roles/components/` has a `*.stories.tsx` file, and `frontend/src/components/form-banner.tsx` exists with a story. `features/users/components/form-banner.tsx` no longer exists.
10. `docs/FRONTEND.md` has a "Roles (`/users/roles`)" section. `docs/WEB.md` no longer lists the `/usuarios/roles` routes or the `roles.html` / `role_form.html` templates. `docs/MIGRATION_PLAN.md` marks the roles screen done. `deploy/nginx/routes/README.md` describes `roles.conf`.
11. The PR description contains a "Review checklist" section with six numbered points, each saying how it was verified, and a list of improvements with reasons (or "none").

## Out of scope
- Role hierarchy, new permission codes, or a `group` field in the permission catalog, the API or a migration.
- Any change to the roles API other than the three added list fields. No new endpoints, and no change to messages, rules or revocation.
- A nav entry for roles in `nav.ts`, or changes to `LANDING_ORDER` and `app/web/navigation.py`.
- Bulk actions, search or filters on the roles table, "select all" checkboxes, and duplicating a role.
- Undo for deleting a role. `ConfirmDialog` is the safeguard, and re-creating a role would give it a new internal name.
- Showing the internal role name or the permission codes anywhere in the UI.
- Changes to the `/users` screen beyond the link, the `FormBanner` import move and the typed fixtures.
- Touching `factory/checks.sh` or `factory/config.json` (protected), `docker-compose.yml` or migrations.

## Assumptions
- **Separate feature folder.** The screen goes in a new `features/roles/` rather than inside `features/users/`. This keeps each feature small, and the boundary rules already allow importing `userKeys` through `@/features/users`.
- **Permission grouping on the client.** Permissions are grouped by code prefix and mapped to the sidebar's four groups. The catalog has no group field, and adding one would be a schema change the issue doesn't ask for.
- **Extended list response.** `GET /api/roles` gains three fields instead of the table fetching every detail. Intake allows additive fields, and one request beats N.
- **Permisos column kept.** The column ("Todos" / "N permisos") stays even though the issue's table names only label, users and badge. The parity rule says nothing from `roles.html` is dropped without a reason.
- **Entry point.** The screen is reached from the `/users` header link plus the "Usuarios" link back, and "Usuarios" stays highlighted. It is a sub-screen of users administration, and intake let the spec choose.
- **Delete count wording.** Delete is only enabled when no user holds the role, so the confirm says "Ningún usuario tiene este rol.". The count for roles with users appears in the disabled reason instead. This satisfies "says how many users would lose it" within the API's rule.
- **URL key and redirects.** The panel's URL key is `role` (`new` or the internal name), mirroring `?user=` on `/users`. The redirect regex accepts `[A-Za-z0-9_]+`, which covers seeded names and `custom_<hex>`.
- **Toast copy.** Toasts drop the trailing period ("Rol creado", "Cambios guardados", "Rol eliminado"), matching the users screen's toasts rather than the Flask notices.
- **No propagation help text.** The note "Un cambio aplica en el siguiente clic" is not carried over. With token revocation it is no longer accurate, and the copy rules forbid explaining internals.
