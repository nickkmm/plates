DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: yes

## Summary
- Accepted: build the `/users` Next screen (list, create, edit, roles, active, password reset) on the users API from #134, and retire the Flask user pages.
- One addition: `GET /api/roles` does not exist yet, but the screen needs it for the role checkboxes and labels. This PR adds a minimal read-only version, shaped as `docs/MIGRATION_PLAN.md` describes.
- The roles pages (`/usuarios/roles/*`) stay on Flask, and the new screen keeps a link to them.
- Risk is high because this touches user administration (roles, deactivation, passwords), deletes Flask routes and changes production nginx routing.

## Scope
Build `/users` the same way as the existing customers, prices and inventory screens (`frontend/src/app/(app)/users/`, `frontend/src/features/users/`), for `users.manage`. A signed-in user without that permission gets the usual "no permission" state.

- **API addition (only what the screen needs):** `GET /api/roles`, read-only, needs `users.manage`, returns every role with its internal `name` and its `label`. Follow the existing `/api` pattern (APIBlueprint, `Cache-Control: no-store`, regenerated `openapi.json` and `frontend` client, API tests). Use the path and shape that `docs/MIGRATION_PLAN.md` lists for the roles API, so the later roles API task can extend it without breaking it. No other roles or permissions endpoints.
- **List:** columns for Usuario, Roles (labels, comma-separated, sorted, "Sin roles" if none), Estado (Activo / Inactivo) and Creado (date in Bogotá time through `src/lib/format.ts`). Creado is kept for parity with `users.html`; drop it only as a documented decision in the PR. Filters for role and active state live in the URL (`nuqs`), and so does the open panel (`user=<id>`, or the "new" state). Include empty, loading and error states. The toolbar has *Nuevo usuario* and a *Roles y permisos* link to the Flask `/usuarios/roles` page.
- **Side panel:** create form (username, password, confirmation, role checkboxes) and edit form (role checkboxes, active switch, plus a separate *Cambiar contraseña* section with password and confirmation). Use `POST /api/users`, `PATCH /api/users/{id}` and `PUT /api/users/{id}/password`. The API's `400 invalid_fields` errors appear under their field. `409` errors appear where they belong: `username_exists` under the username, and `cannot_remove_own_admin` / `last_active_admin` under roles. `cannot_deactivate_self` appears under the active switch. Show success as a toast, with the same messages as today ("Usuario creado.", "Cambios guardados.", "Contraseña actualizada.") or better ones that follow the UX copy rules.
- **Keep the existing help:** keep the rule from `users.html` that users are deactivated, not deleted, as one line of help.
- **Routing switch:** add `deploy/nginx/routes/users.conf` so `/users` goes to the front upstream. Old URLs `/usuarios`, `/usuarios/nuevo` and `/usuarios/<id>` answer a permanent redirect (to `/users`, `/users` with the new panel open, and `/users?user=<id>`). `/usuarios/roles` and everything under it must still reach Flask. Update the `usuarios` entry in `frontend/src/features/shell/nav.ts` to a Next link to `/users`. Update any remaining Jinja links to the user pages (for example `_nav.html` and the roles templates' links back to the users list) so they point to `/users`.
- **Removal:** delete `users.html`, `user_form.html`, the four user routes in `app/auth/admin_routes.py` (`/usuarios`, `/usuarios/nuevo`, `/usuarios/<id>`, `/usuarios/<id>/password`) and their `tests/web/` tests. Keep the roles routes and their tests working. Update `docs/` (FRONTEND.md, WEB.md, MIGRATION_PLAN.md) to match.
- **Tests:** follow the issue's acceptance criteria. Add component tests and Storybook stories. Add Playwright tests where an admin creates a user with two roles and that user sees the union in the sidebar, and where an admin cannot remove their own admin role (message under roles). Include an axe check in light and dark mode. The PR description has the "Review checklist" and the list of improvements the issue asks for.

Left out: the roles screen and the rest of the roles/permissions API (`POST/PATCH/DELETE /api/roles`, `GET /api/permissions`). Those belong to the roles tasks.

## Why
The users API from #134 is merged (`app/auth/users_api.py`) and already answers the field errors and the `409` lock-out codes the panel needs. The screen follows a pattern already used three times (`frontend/src/features/customers/`, `deploy/nginx/routes/customers.conf`). One piece is missing: nothing serves `/api/roles` today (not in `app/` or `openapi.json`), and users only carry internal role names. So a small read-only list of roles has to come with this screen. `docs/MIGRATION_PLAN.md` already fixes its path, so adding it here doesn't take a decision away from the roles task.
