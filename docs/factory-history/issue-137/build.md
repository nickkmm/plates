STATUS: READY

# Build: Roles screen in Next.js at /users/roles

## Summary
- New Next.js "Roles y permisos" screen at `/users/roles` (`features/roles/`): a table plus create and edit panels, grouped permissions and a delete action that is disabled with its reason shown.
- `GET /api/roles` items gain `is_system`, `user_count` and `permission_count`, and the contract and client are regenerated.
- The Flask roles screen, its templates and its web tests are removed. nginx `roles.conf` routes `/users/roles` to Next and 301s the old URLs.
- `FormBanner` is now shared. The `/users` link points at `/users/roles`. Docs updated. Draft PR #241.

## Design plan (frontend-design)
- **Context:** an internal admin sub-screen inside an existing design system (INGSE tokens, the `/users` screen's List / Index + `SidePanel` pattern). The point is to stay consistent with `/users`, so the plan reuses its pieces and does not add a new look.
- **Colour (tokens only):** `background` / `card` surfaces, `border` hairlines on the table and the checkbox groups, `brand-yellow` (`primary`) only on "Nuevo rol", "Crear rol", "Guardar cambios" and checked boxes, `destructive` only on "Eliminar rol" and its confirm, and `muted` for the "Del sistema" badge and the group legends.
- **Type:** the system stack. h1 at 2xl/600, field labels at sm/500, group legends at sm in muted (one step quieter than the "Permisos" label), counts in `tabular-nums`.
- **Wireframe (1280):**
  ```
  Roles y permisos                              [Usuarios] [Nuevo rol]
  Un usuario tiene los permisos de todos sus roles.
  +------------------------------------------------------------------+
  | Rol                          | Permisos      |          Usuarios |
  | Administrador (Del sistema)  | Todos         |                 1 |
  | Bodega                       | 1 permiso     |                 2 |
  +------------------------------------------------------------------+
  4 roles
                                   panel ->  | Bodega            (x) |
                                             | Nombre del rol [....] |
                                             | Permisos              |
                                             |  Ventas   [ ] ...     |
                                             |  Producción [x] ...   |
                                             |        [Guardar cambios]
                                             | ----------------------|
                                             | [Eliminar rol]        |
                                             |  reason in muted text |
  ```
- **Alignment:** left-aligned text and right-aligned numbers. The permission rows are full width so the whole row is a 44 px target.
- **One memorable element:** the permission groups follow the sidebar's own areas, so the checklist reads like the app's map and not like a list of 13 codes. Everything else stays quiet.
- **Template-tell review:** no eyebrows, no middle-dot meta, no numbered markers, no card grid and no arrow suffixes. The badge is the existing `StatusBadge` neutral tone, not a pastel pill. Nothing needed revising.

## References (21st.dev, from the spec)
1. Role Permissions Picker (cnippet-dev): full-row bordered permission options. Used for the permission rows.
2. Select All Checkbox (cnippet-dev, v-checkbox-7): a group header above its checkboxes. Used for one legend per group (no select all).
3. Checkbox group (Origin UI): compact checkbox rows. Used for row density and alignment.
4. Members Table (uvain): a muted badge next to the name, counts right-aligned. Used for the table row.
5. Manage Access Component (ravikatiyar162): locked entries shown inline with their reason. Used for the admin read-only line and the disabled delete reason.

## Changes
- `app/auth/schemas.py`, `app/auth/roles_api.py`: `RoleOut` gains `is_system`, `user_count`, `permission_count` (catalog size for admin), and `list_roles` fills them. Docstrings no longer point at the Flask screen.
- `openapi.json`, `frontend/src/lib/api/schema.d.ts`: regenerated.
- `tests/api/test_roles_api.py`: new `test_each_role_has_its_system_flag_and_counts`. The list-fields test now expects the five keys. Docstring updated.
- Removed `app/auth/admin_routes.py` (and its import, registration and docstring lines in `app/web/app.py`), `app/web/templates/roles.html`, `role_form.html` and `tests/web/test_role_admin.py`. `tests/web/test_csrf.py` drops `TestUsers` (roles-only). `tests/web/test_permissions.py` drops `/usuarios/roles` from the admin loop and uses `/cuadre` for the assign/unassign-admin and old-cookie checks. `app/auth/service.py` and `app/auth/repository/roles.py` docstrings are updated.
- `frontend/src/features/roles/`: `api/` (`roleKeys`, `useRoleList`, `useRole`, `usePermissions`, `useCreateRole`, `useUpdateRole`, `useDeleteRole`, where every write also invalidates `userKeys.roles()`), `schemas.ts` (Zod, messages, `groupPermissions`, `permissionCountText`, `deleteBlockedReason`, `roleChanges`, `placeRoleApiError`), `components/` (`roles-screen`, `roles-view`, `roles-table`, `create-role-panel`, `role-panel`, `role-form`, `permission-groups`, `delete-role-section`, each with stories), `story-fixtures.tsx` and `index.ts`.
- `frontend/src/app/(app)/users/roles/`: `page.tsx`, `loading.tsx`, `error.tsx`.
- `frontend/src/components/form-banner.tsx` (moved from `features/users`) and a new story. The users forms import it from there. The users stories' typed `Role` fixtures get the new fields.
- `features/users/components/users-view.tsx`: "Roles y permisos" is a `next/link` to `/users/roles`. `frontend/test/users.test.tsx` asserts the href.
- `frontend/test/roles-schema.test.ts`, `frontend/test/roles.test.tsx`, `frontend/e2e/roles.spec.ts`: new.
- `deploy/nginx/routes/roles.conf` (new), `users.conf` comment, `routes/README.md`. `tests/test_nginx_conf.py` gets a roles.conf test, and the users test comment is updated.
- Docs: `docs/FRONTEND.md` (new "Roles (`/users/roles`)" section, Users section fixed), `docs/WEB.md` (route rows and template rows removed, `/users/roles` row added, mentions fixed, Flask no-revoke sentence removed, list fields documented), `docs/MIGRATION_PLAN.md`, `docs/README.md`, `README.md`.

## Acceptance criteria
1. [x] Old screen files gone: `git rm` of `app/auth/admin_routes.py`, `roles.html`, `role_form.html` and `tests/web/test_role_admin.py` in commit "Remove the Flask roles screen".
2. [x] `rg -n "admin_routes|url_for\('users\.|usuarios/roles" app tests frontend/src frontend/test docs/WEB.md docs/FRONTEND.md README.md docs/README.md` only matches `docs/FRONTEND.md` lines 666-668, which name the old URLs as redirect sources. That is allowed.
3. [x] `deploy/nginx/routes/roles.conf` has `location = /users/roles { proxy_pass $front; }` and three `absolute_redirect off` 301s (`/usuarios/roles` to `/users/roles`, `/nuevo` to `?role=new`, `~ ^/usuarios/roles/([A-Za-z0-9_]+)$` to `?role=$1`), with no `proxy_set_header`. `tests/test_nginx_conf.py::test_roles_is_routed_to_next_and_the_old_urls_redirect` passes.
4. [x] `gate --quick tests/api/test_roles_api.py tests/api/test_openapi.py tests/test_nginx_conf.py`: 82 passed. It includes `test_each_role_has_its_system_flag_and_counts` (custom role with 2 permissions and 1 user reads `is_system: false, user_count: 1, permission_count: 2`, and admin reads `is_system: true` with the catalog size). `openapi.json` `RoleOut` has the three properties. `npm run gen:api:check` prints "matches".
5. [x] `PORT=5540 npx playwright test e2e/roles.spec.ts`: 5 passed. The tests cover creating Bodega + `inventory.manage`, assigning it in /users and the user seeing "Inventario"; delete disabled with a visible reason (system role, and a role with 1 user); delete through the confirmation; and axe clean in light and dark (list, custom panel, admin panel).
6. [x] `npm run test -- --run`: 32 files, 260 tests passed. This includes `roles-schema.test.ts` (grouping with the "Otros" fallback, error placement, plurals, delete reasons, `roleChanges`) and `roles.test.tsx` (no access; table with badge, "Todos" and plurals; admin read-only with every checkbox checked and disabled and no "Guardar cambios" or "Eliminar rol"; system label disabled with its hint and the delete reason; "2 usuarios tienen" reason; create success; edit success sending only the label; 409 under the label; client rules; 404).
7. [x] Page check: `next dev` on port 5540 with the e2e stubbed API (the same-origin `/api` needs the proxy stack, so the screen was not run against Flask here). Screenshots at 1280 and 375, light and dark, in `C:/Users/nicol/AppData/Local/Temp/claude/s/207565382477/scratchpad/shots/`. As admin, the list shows Rol / Permisos / Usuarios with "Del sistema" badges and "Todos" on Administrador. "Nuevo rol" opens `?role=new` (e2e asserts the URL). A row click opens the panel, with the permissions under "Ventas", "Producción", "Declaraciones" and "Administración". "Sin permiso para esta pantalla" for a user without `users.manage` is covered in `roles.test.tsx`.
8. [x] `frontend/test/users.test.tsx` asserts the "Roles y permisos" link has `href="/users/roles"`. The e2e clicks it and lands on `/users/roles` with "Usuarios" still `aria-current="page"`.
9. [x] Every component in `features/roles/components/` has a `*.stories.tsx`. `frontend/src/components/form-banner.tsx` exists with `form-banner.stories.tsx`, and `features/users/components/form-banner.tsx` is gone (git mv).
10. [x] `docs/FRONTEND.md` has "### Roles (`/users/roles`)". `docs/WEB.md` no longer lists the `/usuarios/roles` routes or the two templates. `docs/MIGRATION_PLAN.md` phase 4 item 4 ends "Done.". `deploy/nginx/routes/README.md` has a `roles.conf` bullet.
11. [x] PR #241's description has "Review checklist" with six numbered points, each saying how it was verified, plus "Improvements over the issue, docs and prototype" with reasons and "Parity decisions".

## Validation
- `factory/bin/gate 044-build-the-roles-screen --quick tests/api/test_roles_api.py tests/web/test_csrf.py tests/web/test_permissions.py tests/api/test_openapi.py`: openapi failed before the regeneration (expected), then passed after it. The other 98 tests passed.
- `factory/bin/gate 044-build-the-roles-screen --quick tests/test_nginx_conf.py tests/api/test_openapi.py tests/api/test_roles_api.py`: PASS (ruff, mypy, 82 passed).
- `npm run typecheck`, `npm run lint`, `npm run gen:api:check`: pass.
- `npm run test -- --run`: 260 passed.
- `PORT=5540 npx playwright test e2e/roles.spec.ts`: 5 passed.
- `npx storybook build` + `STORYBOOK_PORT=5540 npx playwright test --config playwright.storybook.config.ts --grep "Features/Roles|FormBanner|Features/Users"`: 144 passed (axe, light and dark).

## UX audit
```text
# UX audit
Scope: /users/roles (features/roles/*, app/(app)/users/roles/*), components/form-banner.tsx, the /users header link
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no banned aesthetics. Tokens only; StatusBadge neutral; no gradients, glass, eyebrows or arrows.
2 pass: create/edit is a 2-field task in a slide-over (SidePanel), and delete uses one confirm on top of it, as the spec asks.
3 n/a: no single-field rename (the label is edited together with the permissions in the panel).
4 pass: ConfirmDialog "Eliminar el rol <label>", destructive "Eliminar rol", Cancel focused, Esc dismisses (shared component); e2e confirms delete.
5 pass: verb + object buttons, no blame; error copy is the API's messages; disabled reasons say what blocks.
6 pass: RHF mode onTouched (validate on first blur), reValidate on change clears; server errors clear on edit (Vitest "Bodega" -> "Bodega norte"). Submit is never disabled.
7 pass: no new motion; Sheet/AlertDialog motion is shared and already honours reduced motion.
8 pass: Pattern 1 List / Index with SidePanel, same as /users.
9 pass: scrollWidth <= innerWidth at 375 (asserted in the screenshot run); header actions wrap; rows and checkbox rows >= 44 px; buttons h-11.
10 pass: the 1280 and 375 screenshots show the table in its bordered card (L1), the label at body size/500, right-aligned counts and clickable rows with the shared hover/cursor affordance.

## Visual
Screenshots: scratchpad/shots/list-{light,dark}-{375,1280}.png, system-*, create-errors-*-1280, confirm-*-1280
60-30-10: about 85% neutral surface, 12% borders/muted text, yellow only on the primary action and checked boxes.
Glyph/paint: the colour fringes on the "1" counts in the screenshots are subpixel antialiasing in the capture, not a colour.

## Domain skills
anti-slop | pass | no template tells
colour-palette | pass | tokens only; borders for elevation
typography | pass | h1 2xl/600, labels sm/500, legends sm muted
spacing | pass | 4/8 rhythm (gap-2/3/4/6/8); "Permisos" legend gap raised to mb-3 after review
viewports | pass | 375 full-width panel, no overflow
page-patterns | pass | Pattern 1
surfaces | pass | slide-over + named destructive confirm
forms | pass | blur-first, clear on edit, submit always enabled
keyboard | pass | shared DataTable/SidePanel/ConfirmDialog focus handling; axe clean
labels | pass | visible labels and legends on every control; no placeholders
errors | pass | API messages under the field or in one banner; recovery via "Reintentar" / "Cerrar"
verbs | pass | Nuevo rol, Crear rol, Guardar cambios, Eliminar rol, Reintentar
loaders | pass | skeleton rows in the table frame, SkeletonBlock in panels, button loading
empty-states | pass | "Sin roles todavía" + "Nuevo rol"; 404 "No encontramos este rol" + "Cerrar"
defaults | n/a | no preferences or draft persistence in scope
icon-buttons | n/a | no icon-only controls added
motion / transitions / reduced-motion | n/a | no new animation; shared overlays only

## Fixes applied
- More space between the "Permisos" legend and the first group legend (mb-2 -> mb-3).
- Panel stories open from a button, so the story root is never empty.

## Unproven
- The 375 px create-panel error state was not captured: the Next dev-tools badge sits over the stacked footer buttons in the dev build, so the scripted click never reached "Crear rol". The same form is captured at 1280 px, and it validates in Vitest and e2e.
```

## Log
### Round 1
- Read the spec, the users feature (#135) and the roles API (#136). Setup status was 0.
- API: added the three list fields with a test, then regenerated the contract and client.
- Removed the Flask screen and its tests. The admin-assignment check in `test_permissions.py` now uses `/cuadre`, a Flask page `production` can't open, so the behaviour is still tested.
- Built `features/roles`, the route files, the shared `FormBanner`, the `/users` link, the Vitest and Playwright tests and the stories. Added nginx `roles.conf` with a static test and updated the docs.
- The design workflow followed the spec's 21st references; no new searches were needed. Wrote the design plan, loaded `frontend-design`, `surfaces`, `forms` and `errors`, took screenshots at 375 and 1280 in light and dark, and ran the UX audit (above). Ran the Storybook axe scan on the new and touched stories.
- Kept `frontend/AGENTS.md` (rewritten by `next dev`) out of the branch.
- Opened draft PR #241.
