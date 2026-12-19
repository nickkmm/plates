VERDICT: PASS

## Summary
- Adds `GET/POST /api/customers/{id}/users` and `PATCH /api/customers/{id}/users/{user_id}` so staff can list, create (temporary password) and turn on/off a customer's portal users.
- Every endpoint is behind `@permission_required("customers.manage")` (granted only to `admin`), sends `Cache-Control: no-store`, and writes need `X-Requested-With`.
- New users get exactly the `customer` role, `must_change_password = true` and a werkzeug hash. The users SQL stays parameterized in `app/auth/repository/`.
- PATCH is scoped by `user.customer_id == path.customer_id`, so staff users and other customers' users answer 404. Deactivating a user revokes its refresh tokens in the same transaction.
- No secrets, `.env`, data files or new dependencies are committed. Log lines carry no password, hash or token.

## Findings
None.

## Notes
- `app/customers/portal_users_api.py`: the create and update log lines record the portal username (`user=...`). The spec asks for this, and it is a login identifier rather than an ID number or phone. Staff should still not use real personal data such as cédula numbers or emails as portal usernames, because those would then end up in the logs.
- Per the spec, a deactivated portal user's current access token stays valid until it expires, the same as deactivating a staff user today. Only refresh tokens are revoked.
- This is pre-existing and out of scope: `/api/users` still lists and edits portal users, including their roles. An admin could give a portal user (which has `customer_id` set) a staff role there. The `cid` gate in `permission_required` still refuses that user's token on staff endpoints, so the risk is low. A follow-up could hide portal users from `/api/users` or block role changes on them.
- `last_successful_logins` matches login attempts by username, so it would carry over the history of a user that was deleted and whose username was later reused. This leaks no data, but the displayed `last_login_at` could be wrong.
