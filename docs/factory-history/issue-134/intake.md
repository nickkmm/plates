DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: no

## Summary
- Accepted as written: a JSON API for user accounts, at the same level as the `/usuarios` screen.
- The rules already live in `app/auth/service.py`, so the API reuses them and adds no new business rule.
- Rated high risk because it manages logins, roles and session revocation. No migration is needed.
- The roles API (`/api/roles`, `/api/permissions`), the Next.js screen and portal users are left out.

## Scope
Build an `APIBlueprint` under `/api/users` in `app/auth/`, protected by `@permission_required("users.manage")`, following the API conventions in `docs/MIGRATION_PLAN.md` (`{"items": [...]}` lists, `{"error": {"code", "message"}}` errors, `X-Requested-With` on every write, `Cache-Control: no-store` like `/api/auth`):

- `GET /api/users`: every user with id, username, roles (internal names), active flag and whatever else the screen lists today. It never includes `password_hash` or any other secret.
- `POST /api/users` (username, password, password_confirm, roles): returns `201` with the user. It runs the same checks as `service.validate_new_user`: username format, at least one role, known roles, password length, and that both passwords match. Any of those fails with `400` and the service's Spanish message. A duplicate username returns `409` with `Ese usuario ya existe.`
- `GET /api/users/{id}`: one user, or `404`.
- `PATCH /api/users/{id}` (roles and/or active): runs `service.validate_user_update`. Changing your own access returns `409` with the messages for deactivating yourself or removing your own admin role, and so does leaving no active admin (`Debe quedar al menos un administrador activo.`). Bad or empty roles return `400`. A change to the roles, or a deactivation, revokes the user's refresh tokens in the same transaction, as the form does today.
- `PUT /api/users/{id}/password` (password, password_confirm): validated by `service.validate_password`, it sets the hash and revokes the user's refresh tokens. It answers `204`, or `200` with the user if the spec writer prefers that.
- Every write is logged the same way `admin_routes.py` logs it today.
- Regenerate `openapi.json` and the frontend client, and document the endpoints in `docs/`.
- Tests in `tests/api/`: every endpoint and every validation message, plus `401`, `403` and `404`. Also test that refresh tokens are revoked on a role change, a deactivation and a password change, that the PATCH which would leave no active admin returns `409`, and that no response contains `password_hash`.

Out of scope: the roles and permissions endpoints (a separate row in the migration plan), the Next.js users screen, portal users, and removing or changing the Jinja `/usuarios` screen, which stays as it is.

## Why
`app/auth/admin_routes.py` already holds the whole flow and `app/auth/service.py` holds every rule and Spanish message, so this is a thin new layer over existing code, like `app/inventory/api.py` and `app/customers/api.py` before it. The messages already use "tú" (for example "Elige al menos un rol." and "No puedes desactivar tu propio usuario."), so none need rewording. It is rated high risk, not because it is big, but because it touches auth, roles and session revocation.
