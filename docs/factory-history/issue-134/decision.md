ESCALATE

## Summary
- Adds `/api/users` (list, create, read, PATCH roles/active, PUT password) in the new `app/auth/users_api.py`, behind `users.manage`, with every response `no-store`.
- It is a thin layer over the existing `service.py` rules, the repository and `refresh_tokens.revoke_user`, in the same order and transactions as `admin_routes.py`, which is unchanged. No migration, env var, dependency or deploy config changes.
- Gate PASS (2133 tests). The code and security reviews both PASS with no findings. Every spec criterion has a test.
- Escalated because the change manages user accounts, roles and session revocation. Project rules require a person to check that before it merges.

## Why
All approval checks hold: every criterion is met, the gate and reviews pass, and the change stays in scope. But the change touches identity, user roles and route permissions, which is on the always-escalate list and on this project's list of changes a person must check before merging. This decision does not come from any defect.

## Acceptance criteria
1. GET list, three seeded users, five keys: met (`TestList::test_lists_every_user_by_id`; `_user_out` builds exactly id, username, roles, active, created_at).
2. POST 201 and the new user can sign in: met (`TestCreate::test_creates_a_user_who_can_sign_in`).
3. 400 `invalid_fields` per service message, nothing written: met (parametrized test, 6 cases; `FIELD_OF_MESSAGE` maps each message to its field).
4. 409 `username_exists` and 400 `invalid_body`: met (tests listed in build.md).
5. 404 on GET, PATCH and PUT: met (`test_unknown_id_is_404` in each of the three classes).
6. Self-deactivate and self-admin-removal answer 409: met (tests; `CONFLICT_CODE_OF_MESSAGE`).
7. Last active admin answers 409: met (`TestUpdate::test_last_active_admin`; it deactivates the second admin in the DB after login, which the code review accepted).
8. PATCH bad roles give `fields.roles`; a bad or null body gives `invalid_body`: met (tests; I checked the explicit-null rejection in `update_user`).
9. Refresh is revoked on role change, deactivation and password set, and kept on a no-op: met (`TestRevocation`; I checked the revoke condition, which matches `admin_routes.py`).
10. PUT 204, the new password works and the old one fails: met (`TestPassword`).
11. No `password_hash` in any response: met (`TestNoHash`). Spot-check: `grep -c password_hash openapi.json` = 0, and `ManagedUserOut` has no hash field.
12. 401, 403, `missing_requested_with`, no-store: met (`TestAccess`; the blueprint's after_request sets no-store).
13. Log lines: met (`TestLogging` with caplog).
14. The contract is exported and the five operations are present; `gen:api:check` passes: met (build.md; the contract test passes in the gate).
15. Docs: met (WEB.md table and error codes, MIGRATION_PLAN.md #134, CLAUDE.md `app/auth/` bullet).

## For the human
Recommendation: don't merge yet

The change meets the spec and passes every check. This project still requires a person to check anything that touches user roles, route permissions and sessions before merging, and merging deploys to production. Please confirm:

- **Permission model.** Any `users.manage` holder can create admins and set any user's password through the API. That matches the `/usuarios` screen today. Confirm the same power is fine on a JSON endpoint.
- **Revocation.** `update_user` and `set_password` in `app/auth/users_api.py` revoke refresh tokens in the same transaction, using the same condition as `app/auth/admin_routes.py`. Access tokens (5 minutes) stay valid until they expire. This is existing behaviour, not new.
- **No hash leak.** `ManagedUserOut` in `app/auth/schemas.py` and `openapi.json`.
- **Minor.** PUT password validates the body before the 404 lookup, so a bad body sent to an unknown id answers 400, not 404. This is harmless.

Files to look at: `app/auth/users_api.py`, `app/auth/schemas.py`, `app/web/app.py` (CSRF exemption and registration), `tests/api/test_users_api.py`, `docs/WEB.md`.
