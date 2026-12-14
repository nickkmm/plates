DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: no

## Summary
- Accepted as written: finish the roles JSON API (`/api/roles` CRUD plus `GET /api/permissions`) in `app/auth/`.
- `GET /api/roles` already exists from #135 (`app/auth/roles_api.py`); this adds the rest of the endpoints.
- All the business rules already exist in `app/auth/service.py` and the Flask `/usuarios/roles` screen, so no new rule needs deciding.
- Rated high risk because it changes who can do what (permissions) and revokes sessions.

## Scope
Build, behind `users.manage`, following the API conventions in the issue (`{"items": [...]}`, `{"error": {"code", "message"}}`, `X-Requested-With` on writes, `Cache-Control: no-store` like the existing roles API):

- `GET /api/permissions`: the full permission catalog in `sort_order`, each with its code and Spanish label.
- `GET /api/roles/{name}`: one role with its label, system flag, user count and permission codes; `404` if unknown.
- `POST /api/roles`: create a custom role from a label and permission codes. The name is generated with `service.new_role_name()`. Returns `201` with the role.
- `PATCH /api/roles/{name}`: change label and/or permissions. Same rules as the Flask screen: `admin` is read-only (always every permission), so a change to it is rejected; other system roles keep their label but their permissions can change; custom roles can change both.
- `DELETE /api/roles/{name}`: `204`; system roles cannot be deleted; a role with users answers `409` "No se puede eliminar un rol con usuarios asignados."
- Validation reuses `service.validate_role` and `validate_role_delete`: label required and at most 60 characters, unique ignoring case and accents (`409` for a duplicate, including the database UNIQUE race), at least one permission. The Flask screen silently drops unknown permission codes. The API should instead answer `400` for a code that is not in the `permissions` table, so a client bug doesn't go unnoticed.
- When a role's permissions change, revoke the refresh tokens of every user holding that role, in the same transaction, so the new permission set applies on their next refresh (within 5 minutes).
- Regenerate `openapi.json` and the frontend typed client; add API tests in `tests/api/` for each endpoint (success, `400`, `401`, `403`, `404`, `409`), plus the refresh test from acceptance criterion 2; update `docs/WEB.md` ("Roles endpoints") and the `docs/MIGRATION_PLAN.md` status line.

Left out: creating permission codes from the API (out of scope in the issue), the Next.js roles screen and the retirement of the Flask `/usuarios/roles` pages (later tasks).

## Why
The rules all exist and are tested: `new_role_name`, `validate_role`, `clean_permissions` and `validate_role_delete` in `app/auth/service.py`, with the routes in `app/auth/admin_routes.py`. Refresh-token revocation per user exists in `app/auth/refresh_tokens.py` (`revoke_user`). So this is one PR that wires existing rules into `app/auth/roles_api.py`. It changes permissions and sessions, so the risk is high and the change needs a security review.

## Questions
