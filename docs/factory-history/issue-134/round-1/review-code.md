VERDICT: PASS

## Summary
- Adds the users API (list, create, read, patch, set password) in a new `app/auth/users_api.py`, behind `users.manage`, with `no-store` on every response.
- Routes reuse the service validators, the repository and `refresh_tokens.revoke_user`, in the same order and transaction as `admin_routes.py`. No new rule or migration.
- Error mapping follows the spec: `invalid_body`, `invalid_fields` with one field, and 409 codes for a duplicate username and the lock-out rules.
- `ManagedUserOut` has no hash field and the responses are built from models. The contract (`openapi.json`, `schema.d.ts`), docs and CLAUDE.md are updated.
- The tests cover each acceptance criterion, including revocation, no-hash, logging and access. The commits are short and clean.

## Findings
None.

## Notes
- In PUT password, the 404 check comes after body validation, so a bad body on an unknown id gives 400 instead of 404. This is harmless and the spec doesn't fix the order.
- The test for the last active admin deactivates the second admin directly in the database to avoid the self rules. This is reasonable and well commented.
