ESCALATE

## Summary
- Builds `/users` in Next (list, filters in the URL, create and edit panels for roles, the Activo switch and password reset) on the #134 users API, and adds a read-only `GET /api/roles`.
- Deletes the Flask user routes, `users.html`, `user_form.html` and `tests/web/test_users.py`, and repoints the other tests, the navs and the docs.
- Adds `deploy/nginx/routes/users.conf`, which sends `/users` to Next and 301-redirects the old `/usuarios` URLs. `/usuarios/roles/*` stays on Flask.
- Gate PASS (2107 pytest tests). All four reviews are PASS, and the builder reports 17 of 17 criteria met.
- Escalated with "don't merge yet": the PR changes user roles and route permissions and the production nginx routing, and the UI review never rendered the page.

## Why
The work is complete, stays inside intake's Scope, and the evidence is convincing. I spot-checked criteria 10, 11 and 12 in the worktree myself. But the project rules say a person checks any change that touches user roles and route permissions or deploy and hosting config, and this PR does both. Also, the UI and UX reviewers never rendered the page (only the builder took screenshots), so the visual review the UI reviewer asked for before merge is still owed.

## Acceptance criteria
1. `GET /api/roles` returns 200 `{items:[{name,label}]}` with `no-store`, 401 without a token and 403 for production: met. `tests/api/test_roles_api.py` passes. I read `app/auth/roles_api.py`: it has `@permission_required("users.manage")` and the `no-store` after_request.
2. `openapi.json` and `schema.d.ts` are in sync: met (`test_openapi.py` and `gen:api:check` per build.md, and the gate passed).
3. A user created with two roles sees the union in the sidebar: met (Playwright e2e passed, per build.md; the stub is noted below).
4. Removing one's own Administrador role shows the message under Roles: met (e2e passed, per build.md).
5. axe is clean in light and dark with a panel open: met (e2e passed, per build.md).
6. Each API error lands on its field: met (Vitest `placeApiError` covers every 400 key and 409 code, and the stories show each case).
7. Filters and the open panel live in the URL: met (Vitest filter test, e2e reload test).
8. The list columns, labels instead of internal names, and the header and help line: met (`users.test.tsx`, and `grep` finds "se desactiva").
9. A user without `users.manage` gets the no-permission state: met (`users.test.tsx`).
10. The Flask user routes are gone and the roles pages still work: met. I checked myself: the `grep` on `admin_routes.py` finds nothing, the two templates and `test_users.py` are gone, and the roles tests pass in the gate run.
11. `users.conf` routes and redirects correctly and doesn't match `/usuarios/roles`: met. I read the file myself: it has `= /users`, `= /usuarios`, `= /usuarios/nuevo` and `~ ^/usuarios/(\d+)$`, each redirect with `absolute_redirect off`.
12. Both navs link to `/users`: met. I checked the diffs of `nav.ts` and `navigation.py`.
13. Nothing reaches the deleted endpoints: met. My `grep -rnE "users\.(users|user_new|user_edit|user_password)" app tests` finds nothing.
14. `FormField` moved to `src/components/`: met (per the diffstat, the inventory copy is deleted and the new one has a story).
15. Docs updated (FRONTEND.md, WEB.md, MIGRATION_PLAN.md, nginx README): met (per build.md and the diffstat).
16. Frontend lint, typecheck, tests and build pass: met (per build.md).
17. The PR body has the Review checklist, the improvements and the dropped parity items: met (per build.md; I didn't reread the PR body).

## For the human
Recommendation: don't merge yet

I found no defects. The first three checks below are the project's rules for this kind of change: user roles and route permissions, and deploy/hosting config. The last two come from the review notes.

1. **Routing in production (nginx).** Read `deploy/nginx/routes/users.conf` and `deploy/nginx/routes/README.md`. After the deploy, confirm three things:
   - `/users` reaches Next.
   - `/usuarios`, `/usuarios/nuevo` and `/usuarios/5` answer 301 to the right `/users` URL.
   - `/usuarios/roles` and `/usuarios/roles/nuevo` still reach Flask.
   Also check that the nginx reload picks up the new route file (see your memory note about the reload gotcha).
2. **Roles and permissions.**
   - `app/auth/roles_api.py` is a new `/api` endpoint gated by `users.manage` and CSRF-exempt like the other `/api` blueprints (registered in `app/web/app.py`).
   - The Flask user-admin routes are deleted from `app/auth/admin_routes.py`, so user admin now depends only on `app/auth/users_api.py` (#134).
   - Confirm you accept that `tests/web/test_csrf.py` now covers role creation instead of user creation, and that `tests/api/test_auth_api.py` dropped `TestRevocationFromUsuarios`. `test_users_api.py` covers revocation through the API.
3. **Real two-role union.** The e2e union test (`frontend/e2e/users.spec.ts`) runs against a stubbed role-to-permissions map. Sign in on the local stack (:8090) as a user with two roles and confirm the sidebar shows both roles' entries, and that removing your own admin role shows the message under Roles.
4. **Visual check.** The UI and UX reviewers didn't render the page. Look at `/users` at 375 px and 1280 px in light and dark, including the create and edit panels.
5. **Minor (optional).** `frontend/src/features/users/components/user-edit-form.tsx` calls `setError` without `shouldFocus`, so a 409 under Roles doesn't move focus (UX note).
   One design call from the spec: "Inactivo" uses the `neutral` tone rather than `danger`.

Files: `deploy/nginx/routes/users.conf`, `app/auth/roles_api.py`, `app/auth/admin_routes.py`, `app/web/app.py`, `app/web/navigation.py`, `frontend/src/features/users/`, `frontend/e2e/users.spec.ts`, `tests/web/test_csrf.py`, `tests/api/test_auth_api.py`, `tests/web/test_role_admin.py`.
