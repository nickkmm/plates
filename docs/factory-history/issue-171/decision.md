ESCALATE

## Summary
- Builds the portal account base for #171: migration `0023_portal_accounts.sql` (`users.customer_id`, `users.must_change_password`, `account_tokens`, `login_attempts`, the `customer` role and the `portal.pedidos` permission), with the same end schema in `init.sql`.
- Access tokens now carry `cid` and `pwc`. Staff endpoints refuse portal tokens (`portal_user`) and flagged tokens (`password_change_required`). The new `@portal_required` admits only portal tokens, and the new `PUT /api/auth/me/password` changes the password.
- Login is limited to 15 failures per username in 15 minutes (app, 429), and plates-proxy nginx adds a per-IP limit of 10 per minute with a burst of 10.
- Round 1 gate: PASS (2515 tests). Code and security reviews: PASS, no findings. All 12 acceptance criteria are met.
- Escalated because it adds a migration, changes login, sessions and roles, and edits the deploy nginx config. Each of these needs a person's check before merging.

## Why
The work looks correct and complete: the gate passed, both reviews passed, the docs (DATABASE, WEB, ARCHITECTURE, CUSTOMER_PORTAL) are updated, and the change stays inside intake's Scope. But it adds a database migration that runs on deploy, changes the shared auth decorator that every staff endpoint uses, changes login itself, and edits `deploy/nginx/nginx.conf`. This project's rules say a person must check all of these before merging.

## Acceptance criteria
1. Migration 0023 exists, `init.sql` lists it, and the schema tests pass: met. I read the migration and it is idempotent (`IF NOT EXISTS`, `ON CONFLICT DO NOTHING`). checks.md shows the full suite passing.
2. The catalog test passes with `portal.pedidos`: met. It is in `app/auth/permissions.py` (line 32), and the full suite passed.
3. A portal user gets 403 `portal_user` on `GET /api/orders` even with `records.view`: met. `_staff_refusal` in `app/shared/auth.py` checks `cid` before any permission, and `tests/api/test_portal_accounts.py` tests it.
4. `@portal_required` refuses an admin and passes the token's customer id: met. I spot-checked the code: it requires both `customer_id` and `portal.pedidos` in the token, and calls the view with `customer_id=user.customer_id`. Tested in `tests/core/test_auth.py`.
5. A flagged user is blocked until the password change, while me and logout still work: met (TestForcedPasswordChange).
6. The password change rejects a wrong or short password, revokes the old refresh token and clears the flag: met (TestForcedPasswordChange).
7. The 16th attempt gets 429 with the Spanish message even with the right password, and a success resets the count: met. I spot-checked the SQL: it counts failures after `GREATEST(window start, latest success)`. Covered by TestLoginLimit.
8. `me` returns `customer` for portal users and `null` for staff: met (TestPortalUser), read through `app/customers/service.py::get_customer`.
9. The nginx login zone and location: met. I spot-checked: the POST-only map on `$http_x_real_ip`, `rate=10r/m`, `burst=10 nodelay`, `limit_req_status 429`, `proxy_pass $web`. The new location inherits the server-level `proxy_set_header` lines, so `X-Real-IP` still reaches the app.
10. `openapi.json` and the typed client are regenerated: met (`gen:api:check` passed, and the contract test is in the suite).
11. The docs are updated: met (DATABASE, WEB, ARCHITECTURE, CUSTOMER_PORTAL).
12. No `from app.declarations` in `app/auth` or `app/shared`: met. I checked with grep and found nothing; `client_ip` moved to `app/shared/api.py`.

## For the human
Recommendation: don't merge yet

The code looks correct and every check passed. These are the checks the project's rules require from a person before merging, because merging deploys to production and runs the migration:

1. **Migration**: read `app/migrations/0023_portal_accounts.sql` and the matching `init.sql` changes. The migration adds a nullable FK and a defaulted boolean to `users`, two new tables, and one role, permission and grant row. It is additive and idempotent, but it runs on production when you merge. The orchestrator added the file at your request because auto mode blocks the builder from writing migrations.
2. **Auth and login**: check `app/shared/auth.py` (`_staff_refusal` now runs on every staff endpoint, and `portal_required` is new), `app/shared/tokens.py` (optional `cid`/`pwc` claims, so tokens issued before the deploy stay valid), `app/auth/api.py` and `app/auth/login.py` (the login limit and `PUT /api/auth/me/password`), and `app/auth/login_limit.py`.
3. **Lockout as denial of service** (from the security review): anyone can lock any known username, including an admin, with 15 bad attempts. Refused 429 attempts also count as failures, so a slow trickle of requests keeps an account locked indefinitely, and there is no admin unlock yet. Confirm you accept this until a follow-up adds an unlock. If not, ask for the 429 attempts to stop counting.
4. **Deploy config**: `deploy/nginx/nginx.conf` gets a `limit_req_zone` and a new `location = /api/auth/login`. Confirm the informes nginx really sets `X-Real-IP`. If it doesn't, the key is empty and the per-IP limit silently does nothing.
5. **Follow-ups the reviews noted, all outside this task's scope**: `login_attempts` stores IPs (personal data under Ley 1581) and is never pruned. The current-password check of `PUT /api/auth/me/password` is not rate limited.
