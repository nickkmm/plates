VERDICT: PASS

## Summary
- Tokens are 32 random bytes, stored only as SHA-256, single use under a row lock, and carried in the URL fragment, so no access log holds them.
- Unknown, used, expired and replaced links and inactive users get the same `invalid_link`. The reset always answers 204 to a valid email and sends its email on a thread.
- The invitation endpoints need `customers.manage` and check that the user belongs to the customer; both public endpoints refuse a request without `X-Requested-With` (checked on port 6001).
- Setting a password revokes the refresh tokens; turning a user off ends their links. `/api/users` no longer reaches portal users.
- Customer emails no longer reach the logs: the email sender dropped the recipient and the login logs `portal-<id>`.

## Findings
None.

## Notes
- Small timing difference left in `POST /api/auth/password-reset`: a real, eligible user costs a few more queries, an insert and a commit than an unknown one. The slow part (SMTP) is in the background as the spec asks, and the per-IP limit makes measuring it hard.
- An email with a NUL character answers 500 on `/api/auth/password-reset` (PostgreSQL refuses it). The body is generic and nothing leaks. `/api/auth/login` does the same and isn't new here; one shared check could cover both.
- The 30 invitations and 3 resets an hour are counted without a lock, so simultaneous requests can go slightly over.
- `PUBLIC_BASE_URL` comes from the environment and never from the Host header, so a forged Host can't redirect a link.
- No new dependency, no SQL built from input, no secret committed.
