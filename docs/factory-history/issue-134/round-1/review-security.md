VERDICT: PASS

## Summary
- Adds the `/api/users` JSON API (list, create, read, PATCH roles/active, PUT password) in `app/auth/users_api.py`.
- Every route is behind `@permission_required("users.manage")`; writes get the shared `X-Requested-With` check (the blueprint is CSRF-exempt like the other `/api` blueprints) and every response is `no-store`.
- Responses are built from `ManagedUserOut`, which has no `password_hash`; tests check that no body contains the hash.
- Role changes, deactivations and password sets revoke refresh tokens in the same transaction as the write, the same way `admin_routes.py` does it. Tests cover this.
- No new dependencies, secrets, migrations or SQL; the lock-out rules (yourself, last active admin) are reused unchanged from `service.py`.

## Findings
None.

## Notes
- Access control is the same as on the Jinja `/usuarios` screen: a `users.manage` holder can create admins and set any user's password. That is already allowed today, not a new escalation path.
- Bodies are validated by hand with strict, `extra="forbid"` Pydantic models; an explicit `null` on PATCH is refused. Usernames go through `USERNAME_RE` before reaching the repository, which uses the existing parameterized queries.
- Logs carry only the actor's and target's usernames and role names, the same lines as `admin_routes.py`. They never contain passwords or hashes. The `ValidationError` detail is not echoed back to the client.
- `permission_required` reads permissions from the access token (5-minute life), so a demoted admin keeps API access until that token expires. This is pre-existing and documented in `app/shared/auth.py`, not made worse here.
- Login rate limiting is still out of scope (see the pending decision); these endpoints need `users.manage`, so they add no unauthenticated abuse surface.
