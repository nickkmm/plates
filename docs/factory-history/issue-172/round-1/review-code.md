VERDICT: PASS

## Summary
- Adds GET, POST and PATCH under `/api/customers/{id}/users` in a new `app/customers/portal_users_api.py`. The users writes go through the new `app/auth/portal_accounts.py`, so no users or login_attempts SQL sits in `app/customers`.
- The eligibility rule (`portal_ineligibility`) checks type first, then document. POST checks the customer (404), eligibility (409), then the fields (400) and the duplicate username (409), as the spec orders them.
- Deactivating a user revokes its refresh tokens in the same transaction. A user of another customer, a staff user and an unknown id all answer 404.
- Contract, typed client, docs and CLAUDE.md are updated. 17 new tests cover the acceptance criteria. checks.md shows 2531 passed.

## Findings
None.

## Notes
- `set_portal_user_active` never checks that the customer exists. A PATCH on an unknown customer still answers 404, because the user's `customer_id` can't match. Behaviour is correct.
- `create_user` keeps its old defaults, so existing callers are unchanged.
