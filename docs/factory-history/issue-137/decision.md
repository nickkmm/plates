ESCALATE

## Summary
- Builds the Next.js "Roles y permisos" screen at `/users/roles` (list, create, edit, delete, with permissions grouped) on top of the roles API merged in #136.
- `GET /api/roles` items gain three fields: `is_system`, `user_count` and `permission_count`. The contract and the typed client are regenerated.
- Deletes the Flask roles screen (`admin_routes.py`, `roles.html`, `role_form.html`, their web tests) and adds nginx `roles.conf`, which routes `/users/roles` to Next and 301s the old URLs.
- The gate passed on e32e27a (2133 pytest). All four reviews say PASS with no findings. Every spec acceptance criterion is met.
- Escalated because a person must merge, and because this changes the user roles and permissions admin and the production nginx routing.

## Why
The work matches the spec and stays inside intake's Scope, and the evidence is solid: I spot-checked criteria 1 to 3 and the API change myself. But the change replaces the screen that edits role permissions (route permissions in this project) and changes nginx routing, which is deploy/hosting config. The project rules say a person must check both before merge. Also, the screen was only run against a stubbed API, never against the real Flask and nginx stack.

## Acceptance criteria
1. Old screen files gone: met. I checked that `app/auth/admin_routes.py`, `roles.html`, `role_form.html`, `tests/web/test_role_admin.py` and the old `features/users/components/form-banner.tsx` are all absent in the worktree.
2. No references to the old screen: met. I ran the spec's `rg` myself. It matches only `docs/FRONTEND.md` lines 666-668, which describe the old URLs as redirect sources, and the spec allows that.
3. nginx `roles.conf`: met. I read the file: `location = /users/roles { proxy_pass $front; }`, three 301s with `absolute_redirect off`, the regex capture limited to `[A-Za-z0-9_]+`, and no `proxy_set_header`. There is also a static test in `tests/test_nginx_conf.py`.
4. API list fields, `openapi.json` and `gen:api:check`: met. I read the diff: the change only adds fields, and `list_roles` is still behind `users.manage`. The new test passes and the gate's full pytest run passed.
5. Playwright `e2e/roles.spec.ts`: met per build.md (5 passed). It covers the Bodega / `inventory.manage` / Inventario flow, delete disabled with its reason, and axe in light and dark.
6. Vitest (`roles.test.tsx`, `roles-schema.test.ts`): met per build.md (260 tests passed).
7. Running page check: partly met. It ran under `next dev` with the e2e stubbed API, not against Flask behind the proxy. Screenshots were taken at 375 and 1280 px in light and dark. The UI and UX reviewers did not render the page.
8. `/users` link to `/users/roles`: met. `users.test.tsx` asserts the href.
9. Stories for every component, and `FormBanner` moved: met. I confirmed the file list in the diff.
10. Docs (`FRONTEND.md`, `WEB.md`, `MIGRATION_PLAN.md`, nginx `README.md`): met per the diff stat and build.md.
11. PR description with a 6-point "Review checklist" and improvements with reasons: met. I read PR #241's body.

## For the human
Recommendation: don't merge yet

What to check before merging:
1. **Roles and permissions (access control).** Merging removes the only Flask screen that edits role permissions, and the new screen writes through `/api/roles`. On a local stack (`factory/bin/local-env`, :8090), sign in as admin and open `/users/roles`. Create a role, change a system role's permissions, confirm that `admin` is read-only, and confirm that delete is blocked for a role with users. Check that a non-admin gets "Sin permiso para esta pantalla". The screen has only been run against a stubbed API, never the real stack.
2. **nginx routing (production config).** Read `deploy/nginx/routes/roles.conf` and the comment change in `users.conf`. Confirm that `/usuarios/roles`, `/usuarios/roles/nuevo` and `/usuarios/roles/<name>` redirect correctly behind the edge proxy. Flask no longer serves these paths, so any request that misses nginx gets a 404.
3. **Issue's `npm run build`.** The issue's criterion 5 includes `npm run build`, but build.md does not report running it (lint, typecheck and test are reported). Run `cd frontend && npm run build` or confirm that CI does.
4. Minor notes from the reviews (none block the merge): one docstring line in `app/auth/roles_api.py` is over-long, and "Cambios guardados" shows even when nothing changed.

Files to look at: `deploy/nginx/routes/roles.conf`, `deploy/nginx/routes/users.conf`, `app/auth/roles_api.py`, `app/auth/schemas.py`, `app/web/app.py`, `tests/web/test_permissions.py`, `frontend/src/features/roles/components/role-panel.tsx`, `frontend/src/features/roles/components/role-form.tsx`, `frontend/src/features/roles/schemas.ts`.
