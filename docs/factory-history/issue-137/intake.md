DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted as written: a Next.js `/users/roles` screen to list, create, edit and delete roles, which replaces the last Jinja auth page.
- The API it needs (#136, `app/auth/roles_api.py`) is merged, so this is front-end work, an nginx route and the removal of the Flask screen.
- It follows the same pattern as the `/users`, `/prices`, `/inventory` and `/customers` moves already on `main`.
- Risk is high because it changes who can do what (role permissions), moves a live route in nginx and deletes the Flask screen.

## Scope
Build:
- A Next screen at `/users/roles` (with `loading.tsx` and `error.tsx`), gated by `users.manage` like the API. A table lists each role's label, its number of users and a "system" badge. A panel opened from the table (its open state lives in the URL) creates or edits a role: label, plus permissions as checkboxes grouped by the `/api/permissions` catalog.
- Parity with `roles.html`, `role_form.html` and `app/auth/admin_routes.py`. `admin` is read-only (no form, and a short line saying why). Other system roles can change their permissions but not their label. Custom roles can change both. Delete goes through `ConfirmDialog` and says how many users would lose the role. Delete is disabled for system roles and for roles with users, with the reason shown. The API's Spanish messages (duplicate label, empty label, `409`, `403`) appear as a field error or a top banner, and success shows as a toast.
- `GET /api/roles` returns only `name` and `label`. `GET /api/roles/<name>` has `is_system`, `user_count` and `permissions`. If the table needs the count and the badge for every row, the spec may add those fields to the list response, as long as the change only adds fields (the `/users` screen reads that list). Then regenerate `openapi.json` and the typed client.
- A way to reach the screen. The nav has no roles entry today (only "Usuarios" at `/users`). The spec decides between a link from the `/users` screen and a nav entry, and keeps the `/users` entry from also lighting up on `/users/roles` if that would be confusing.
- `deploy/nginx/routes/roles.conf`, following `users.conf`: `/users/roles` goes to the `front` upstream, and `/usuarios/roles`, `/usuarios/roles/nuevo` and `/usuarios/roles/<name>` get a permanent redirect to the new path.
- Delete `app/auth/admin_routes.py` and its blueprint registration, `roles.html`, `role_form.html` and `tests/web/test_role_admin.py`. Remove the role-route cases from `tests/web/test_csrf.py` and `tests/web/test_permissions.py`. Fix any `url_for('users.roles')` or link that still points to the old screen, and update the docs that describe it.
- Tests: component tests and Storybook stories for each state, and Playwright plus axe in light and dark mode, covering the issue's two scenarios (create "Bodega" with `inventory.manage`, assign it in /users, the user sees Inventario; deleting a role with users is blocked and says why).
- A PR description with the six-point "Review checklist" and the list of improvements, as the issue asks.

Left out (as the issue says): role hierarchy and new permission codes.

## Why
The issue is detailed and fits the migration plan. Everything it depends on already exists: `roles_api.py` provides list, detail, create, update, delete and the permission catalog, and `frontend/src/features/users/` plus `deploy/nginx/routes/users.conf` set the pattern to copy. That makes it one PR of the same size as the `/users` move. It is rated high risk because it edits role permissions (and with them, refresh-token revocation), changes production nginx routing and deletes a working Flask screen.
