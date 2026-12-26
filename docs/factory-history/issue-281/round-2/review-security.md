VERDICT: PASS

## Summary
- Round 2 adds no route, query or dependency. Its only back-end change turns a malformed address into `EmailError`, with a message that doesn't contain the address.
- Links are still 32 random bytes, stored as SHA-256, used once under a row lock, and carried in the URL fragment.
- Both invitation endpoints need `customers.manage` and check the user's customer. The two public endpoints are limited per IP in plates-proxy and need `X-Requested-With`.
- Setting a password revokes the refresh tokens, turning a user off ends their links, and `/api/users` can't reach portal users.
- No log call added by the branch writes a token, a password or a customer's email.

## Findings
None.

## Notes
- Judged from the code and tests; the live API checks of round 1 were not repeated.
- Accepted leftovers from round 1: the small timing difference in `POST /api/auth/password-reset` (the SMTP send is in the background), the 500 for a NUL character in an email, and hourly limits counted without a lock.
- The temporary password stays only in component state until *Listo*, as before.
