STATUS: READY

# Build: Portal accounts: customer link, cid token claim, forced password change, login rate limit

## Summary
- Adds the portal account base: `users.customer_id`, `users.must_change_password`, the `account_tokens` and `login_attempts` tables, the `customer` role and the `portal.pedidos` permission (migration `0023_portal_accounts.sql` and `init.sql`).
- Access tokens carry `cid` and `pwc`. Staff endpoints refuse portal tokens (`portal_user`) and flagged tokens (`password_change_required`). `@portal_required` hands the view the token's customer id.
- `PUT /api/auth/me/password` changes the password and ends every other session. `GET /api/auth/me` returns `must_change_password` and `customer`.
- Login is limited per username in the app (15 failures in 15 minutes, 429) and per IP in plates-proxy (10 per minute, burst 10).
- The migration file was added by the orchestrator at the owner's explicit request (commit 79e17f3), because auto mode blocks the builder from writing `app/migrations/*.sql`.

## Changes
- `app/migrations/0023_portal_accounts.sql` (added by the orchestrator at the owner's request, with the builder's SQL): the columns, tables, indexes, role, permission and grant, idempotent.
- `init.sql`: `users.customer_id` (FK to customers, index `users_customer_id_idx`) and `users.must_change_password`; tables `account_tokens` and `login_attempts` with their indexes; role `customer` (`Cliente`, system); permission `portal.pedidos` (sort 14); grant (`customer`, `portal.pedidos`); `0023_portal_accounts.sql` in `schema_migrations`.
- `app/auth/permissions.py`: `portal.pedidos` between `users.manage` and `customer_pedidos.review`.
- `app/shared/tokens.py`: keyword-only `customer_id`/`must_change_password` on `issue_access_token`; optional `cid`/`pwc` claims checked for type; `AccessClaims.customer_id`/`must_change_password`; docstring.
- `app/shared/auth.py`: `_staff_refusal` (401, then 403 `password_change_required`, then 403 `portal_user`) used by `@authenticated` and `@permission_required`; new `@portal_required`; message constants; docstring.
- `app/shared/api.py`: `client_ip` moved here; `app/declarations/antispam.py` re-exports it.
- `app/auth/repository/users.py`: `UserRecord.customer_id`/`must_change_password`, `set_must_change_password`. New `app/auth/repository/login_attempts.py` (`insert_login_attempt`, `count_recent_login_failures`: failures after max(window start, latest success)), exported from `__init__.py`.
- New `app/auth/login_limit.py`: `LOGIN_MAX_FAILURES`, `LOGIN_WINDOW`, `MSG_TOO_MANY_ATTEMPTS`, `is_locked`, `record_attempt`.
- `app/auth/login.py`: `set_token_cookies` passes `customer_id` and the flag; new `change_password` (one transaction: hash, clear flag, revoke all refresh tokens, issue one; logs the user id).
- `app/auth/api.py`: login checks or records attempts and answers 429; `LoginResponse.must_change_password`; `me` returns `must_change_password` and `customer` (through `app/customers/service.py::get_customer`, only for `cid` tokens); new `PUT /me/password`; docstring. `app/auth/schemas.py`: `MeCustomer`, `PasswordChange`, new fields. `app/customers/service.py`: `get_customer`.
- `deploy/nginx/nginx.conf`: POST-only `map` on `$http_x_real_ip`, `limit_req_zone ... zone=login:10m rate=10r/m`, `location = /api/auth/login` with `burst=10 nodelay`, `limit_req_status 429`.
- `openapi.json`, `frontend/src/lib/api/schema.d.ts`: regenerated.
- Tests: `tests/core/test_tokens.py`, `tests/core/test_auth.py`, `tests/core/test_permissions.py`, `tests/api/test_auth_api.py` (me/login bodies), new `tests/api/test_portal_accounts.py`, `tests/test_nginx_conf.py`, `tests/conftest.py` (TABLES), `tests/test_schema_migrate.py` (`_APP_TABLES`, seeded roles/grants, 0023 twice-apply test). Also `tests/api/test_openapi.py` (the new operation and its `FieldErrorResponse` 400), `tests/core/db/test_roles.py` (the `customer` role in the order, 15 permissions) and `tests/api/test_roles_api.py` (4 seeded roles).
- Docs: `docs/DATABASE.md`, `docs/WEB.md`, `docs/ARCHITECTURE.md`, `docs/CUSTOMER_PORTAL.md`, `app/main.py` docstring, `CLAUDE.md` (`login_limit.py` in the `app/auth/` bullet).

## Acceptance criteria
1. [x] Migration exists, `init.sql` lists it, `pytest tests/test_schema_migrate.py` passes (twice-apply test, init-vs-migrations comparison with the new tables): quick gate passed, see Validation.
2. [x] `permissions_table_matches` passes; `portal.pedidos` in `app/auth/permissions.py`: `tests/test_schema_migrate.py` ran in the quick gate, and `TestPermissions` was not among the failures.
3. [x] Portal user gets 403 `portal_user` on `GET /api/orders` despite `records.view`: `test_portal_accounts.py::TestPortalUser::test_token_carries_cid_and_staff_endpoints_refuse_it` passes.
4. [x] `@portal_required` refuses an admin token, passes the portal token's customer id: `test_auth.py::TestPortalUsers` passes.
5. [x] Flagged user gets `password_change_required` until the change, then 200; me and logout work: `TestForcedPasswordChange::test_flagged_user_is_blocked_until_the_change` and `test_logout_works_while_flagged` pass.
6. [x] Wrong current or short new password gives 400, old refresh token revoked, `must_change_password: false`: the `TestForcedPasswordChange` tests pass.
7. [x] 16th attempt gives 429 with the Spanish message even with the right password; a success resets the count: `TestLoginLimit` passes.
8. [x] me returns `customer {id, name}` for a portal user and `null` for staff: `TestPortalUser` passes.
9. [x] nginx login zone and location: `tests/test_nginx_conf.py::test_login_is_limited_per_client_ip` passes.
10. [x] openapi.json has `PUT /api/auth/me/password`, the 429 on login and the new fields: regenerated; `npm run gen:api:check` printed "schema.d.ts matches openapi.json".
11. [x] Docs updated: DATABASE, WEB, ARCHITECTURE and CUSTOMER_PORTAL (as listed under Changes).
12. [x] No `from app.declarations` in `app/auth` or `app/shared`; the customer name is read only through `app/customers/service.py::get_customer`.

## Validation
- Full `factory/checks.sh` in the worktree on commit 964c8b1, with the job database (`TEST_POSTGRES_DB=plates_test_79`, `TEST_REQUIRE_DB=1`): exit 0, 2515 passed.
- `factory/bin/gate 079-add-portal-users-customer --quick tests/api/test_openapi.py tests/core/db/test_roles.py tests/api/test_roles_api.py`: QUICK: PASS, 94 passed.
- After the migration was added: `factory/bin/gate 079-add-portal-users-customer --quick tests/test_schema_migrate.py tests/api/test_portal_accounts.py tests/api/test_auth_api.py tests/core/test_auth.py`: QUICK: PASS, 141 passed.
- `factory/bin/gate 079-add-portal-users-customer --quick tests/core/test_auth.py tests/core/test_tokens.py tests/api/test_portal_accounts.py tests/api/test_auth_api.py tests/test_schema_migrate.py tests/core/test_permissions.py tests/core/test_antispam.py tests/test_nginx_conf.py`: before the migration was added, 221 passed and 4 failed, all 4 because the file was missing.
- `ruff check app` and `mypy app`: pass. `ruff check` on the changed test files: pass.
- `frontend`: `npm run lint` pass, `npm run typecheck` pass, `npm run gen:api:check` pass. `npm run test -- --run`: the first run had 1 failure out of 660; a second run showed no failures, so the first looks flaky (no front-end source changed besides the generated types).

## Log
### Round 1
- Built the whole spec except the migration file. Auto mode blocked `app/migrations/0023_portal_accounts.sql`, and also blocked a scratchpad-only check of its SQL. Committed in 5 commits, pushed, and opened draft PR #277 (its body says the migration is missing). Marked BLOCKED until the owner adds the file.
- Blocker cleared: the orchestrator, at the owner's explicit request, added `app/migrations/0023_portal_accounts.sql` with exactly the SQL from this build.md (commit 79e17f3) and ran the schema tests (53 passed). I pulled, reran the quick gate on the schema, portal account, auth API and auth tests (141 passed), checked that `origin/main` merges cleanly (it only changed `factory/bin/job`), and set STATUS: READY.
- Gate failure (full checks.sh: 15 failed): `test_openapi.py` did not list `PUT /api/auth/me/password` or its `FieldErrorResponse` 400. `tests/core/db/test_roles.py` expected 14 permissions and no `customer` role in the system-role order. `tests/api/test_roles_api.py::TestCreate` expected 3 seeded roles. The code behaves as the spec intends, so I fixed the tests' expectations (commit 964c8b1), pushed, and ran the full checks.sh myself: exit 0, 2515 passed.
