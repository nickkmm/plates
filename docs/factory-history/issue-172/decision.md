ESCALATE

## Summary
- Staff can now list, create (username plus temporary password) and turn on or off a customer's portal users through `/api/customers/{customer_id}/users`, behind `customers.manage`.
- Intake cut the issue down: email invitations, password reset by email and their rate limits are left for a follow-up, because `users` has no email column yet.
- The gate passed on 92e6642 (ruff, mypy, 2531 tests). The code and security reviews both say PASS with no findings.
- The change creates user accounts, assigns roles and revokes sessions, so a person has to check it before merging.

## Why
All 12 spec criteria are met, the gate passed and the change stays inside intake's Scope. No migration, env var, compose, Dockerfile, CI or dependency changed. But the change touches identity and access: it creates `users` rows with the `customer` role, sets `must_change_password` and revokes refresh tokens. This project's rules call for a person to check any change to login, sessions, user roles or route permissions. The PR also closes only part of issue #172, and only a person can accept that split.

## Acceptance criteria
1. GESTOR create answers 201, active, flagged, `customer_id` and `["customer"]` role: met (`TestCreate::test_creates_a_flagged_customer_user`; the gate's full run passed).
2. The new user logs in, is held by the password-change gate, and the list then shows `last_login_at`: met (`test_created_user_logs_in_and_changes_the_password`).
3. Ineligible customers answer 409 `customer_not_eligible` with the type-first messages: met. I read `portal_ineligibility` in `app/customers/service.py` and it checks the type first, then document type and number.
4. A taken username, staff or portal, answers 409 `username_exists`: met (the UniqueViolation becomes `PortalUsernameExistsError`; there is a test).
5. 400 `invalid_fields` and `invalid_body` cases: met (tests).
6. The list is scoped to the customer and ordered by id, with 404 for an unknown customer: met (`list_users_for_customer` filters on `customer_id`; `TestList`).
7. Deactivating revokes refresh tokens and blocks login, and turning back on works: met (`set_portal_user_active` calls `refresh_tokens.revoke_user` in the same transaction; there is a test).
8. PATCH answers 404 for another customer's user, a staff user or an unknown id, and 400 for bad bodies: met (`user.customer_id != customer_id` returns None; there is a test).
9. 401, 403 `forbidden`, 403 `portal_user`, 403 `missing_requested_with` and no-store on every response: met (`TestAccess`, plus an `after_request` hook that sets no-store).
10. The contract and typed client are regenerated: met. I checked: `openapi.json` has the two paths and `schema.d.ts` has 5 `PortalUserOut` hits.
11. No users or login_attempts SQL in `app/customers`: met. I ran the grep myself: exit 1, no output.
12. Docs and CLAUDE.md are updated: met (`docs/WEB.md`, `docs/CUSTOMER_PORTAL.md`, `docs/DOMAINS.md`, `CLAUDE.md`).

## For the human
Recommendation: don't merge yet

Reasons:
- **Auth and identity change.** This PR creates login accounts, assigns the `customer` role and revokes sessions. The project rules say a person checks any change to login, sessions or user roles before merging. The code looks right and both reviews found nothing, so this check should be short.
- **The issue was cut down.** The PR delivers only the direct-creation part of #172. Invitations, email reset, the 429 rate limits and pending invitations in the list are left out, because they need a `users.email` column (a migration and a schema decision). Issue #172's own acceptance criteria 1 (the invitation parts), 2 and 3 are therefore not met here. Decide whether to accept this split and open a follow-up issue for the rest. As written, `Closes #172` would close the issue with that work still undone.
- **Product calls in the spec's Assumptions:**
  - Turning a portal user back on does not re-check eligibility.
  - A deactivated user's current access token stays valid until it expires; only refresh tokens are revoked, as for staff today.
  - The POST body has no password confirmation.
- **Follow-up from the security review, from before this PR:** `/api/users` still lists portal users and can edit their roles. The `cid` gate still blocks their tokens on staff endpoints, so the risk is low. Consider hiding portal users there in a follow-up.

Files to look at:
- `app/auth/portal_accounts.py`: creation, role, flag, and the active toggle with revocation.
- `app/customers/portal_users_api.py`: permission, no-store, the 404 scoping and the order of checks.
- `app/auth/repository/users.py` and `app/auth/repository/login_attempts.py`: the new SQL.
- `app/customers/service.py`: `portal_ineligibility` and its Spanish messages.
- `tests/api/test_customer_portal_users_api.py`
