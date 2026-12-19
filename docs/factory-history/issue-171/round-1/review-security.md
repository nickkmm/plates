VERDICT: PASS

## Summary
- Adds the portal account base: `users.customer_id` / `must_change_password`, the `account_tokens` and `login_attempts` tables, the `customer` role and `portal.pedidos` (migration 0023 plus `init.sql`).
- Access tokens carry optional `cid` / `pwc` claims, and `decode_access_token` rejects them when they have the wrong type. `@permission_required` and `@authenticated` refuse portal tokens and flagged tokens. `@portal_required` takes the customer id from the signed token only and refuses staff admins.
- `PUT /api/auth/me/password` checks the current password and stores a werkzeug hash. In one transaction it also clears the flag, revokes every refresh token and issues a new one. It logs only the user id.
- Login is limited per username in the app (15 failures in 15 minutes, checked before the password). nginx adds a loose per-IP limit on `X-Real-IP` for POSTs only. All the new SQL is parameterized.
- No secrets, `.env`, data files or new dependencies are committed.

## Findings
None.

## Notes
- Lockout as denial of service: anyone can lock any known username, including an admin, with 15 bad attempts. Because refused (429) attempts are also recorded as failures, one request every few minutes keeps an account locked forever. The owner chose this design and the spec states it. Once admins can unlock accounts, a follow-up could let an admin clear the lock, or stop counting the 429 attempts toward it.
- The check and the insert are not atomic (`app/auth/api.py` login). Concurrent requests can make a few more than 15 guesses in one window. The nginx per-IP limit (10/min, burst 10) caps this for a single address, so it is not blocking.
- `PUT /api/auth/me/password` does not rate-limit its current-password check. The spec puts this out of scope, and the caller already needs a valid access token. The 5-minute access-token lifetime and the per-IP nginx zone do not cover this route, so it is worth adding when the portal is opened to customers.
- `login_attempts` stores usernames and client IPs and is never pruned. IPs are personal data under Ley 1581, so a retention or pruning job should follow (the spec defers it).
- Already the case before this change: `authenticate` returns early for unknown usernames without checking a hash, so response times can reveal which usernames exist. The per-username limit does not make this worse.
- `must_change_password` is enforced from the token. A flagged user's token stays flagged until a refresh or the password change, and the reverse holds when an admin later flags a user: an existing token is unaffected for up to 5 minutes. This is the same lag as permission changes, so it is acceptable.
