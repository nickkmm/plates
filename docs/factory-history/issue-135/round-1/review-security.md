VERDICT: PASS

## Summary
- Adds a read-only `GET /api/roles` (name and label only) behind `@permission_required("users.manage")`, with `Cache-Control: no-store` and tests for 401 and 403.
- Moves the users screen to Next (`/users`) on top of the existing `/api/users`, which still enforces `users.manage` and every self-lockout rule on the server.
- Deletes the four Flask `/usuarios` user routes. This removes attack surface, and the audit logging lives on in `users_api.py`.
- The nginx route file only proxies `= /users` and returns 301s. The id redirect accepts digits only, so there is no open redirect, and `/usuarios/roles/*` still reaches Flask's admin-only routes.
- No secrets, no new dependencies, no raw HTML rendering, and no logging of passwords or personal data.

## Findings
None.

## Notes
- `app/auth/roles_api.py`: the blueprint is CSRF-exempt, like the other `/api` blueprints. That is acceptable because it is GET-only and the shared `/api` `X-Requested-With` guard still applies.
- `app/auth/roles_api.py`: it exposes internal role names to `users.manage` holders only. Those names were already sent as form values on the old Flask screen, so nothing new is exposed.
- `frontend/src/features/users/components/user-password-form.tsx` and `create-user-form.tsx`: the password fields are `type="password"` with `autocomplete="new-password"`, and no password value is logged or kept in the URL state.
- `frontend/src/app/(app)/users/error.tsx`: `console.error(error)` copies the customers pattern. It logs the client-side error object only and adds no new exposure.
- `frontend/e2e/users.spec.ts`: the passwords in it are fake data for the in-memory stub, not real credentials.
- `tests/web/test_csrf.py`: the CSRF coverage for user creation moved to role creation. User creation is now covered by the `/api` `X-Requested-With` requirement, which `tests/api/test_users_api.py` exercises.
