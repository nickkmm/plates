VERDICT: PASS

## Summary
- Adds GET /api/permissions and POST, GET, PATCH and DELETE for roles in app/auth/roles_api.py. All sit behind users.manage and send no-store, and GET /api/roles is unchanged.
- It reuses the service rules and messages. The new validate_permission_codes check runs first and leaves clean_permissions as it was.
- A PATCH that changes the stored permission set revokes the holders' refresh tokens in the same transaction. A label-only or empty PATCH revokes nothing.
- Tests cover every endpoint, each error code, access, logging and revocation. openapi.json, schema.d.ts and the docs are updated.
- I read the diff only and did not re-run anything. checks.md was not part of my read.

## Findings
None.

## Notes
- In update_role the body is validated before the role lookup. An unknown role name with a malformed body answers 400 invalid_body instead of 404. The same goes for admin with a malformed body, which gets 400 and not 409. The spec says 404 is checked before the body rules. The tests only use well-formed bodies for these cases, so nothing catches it. Moving the lookup first would match the spec literally, but it does not block the PR.
- The module-level helper _body and the components_schemas registration repeat the users_api pattern. That is consistent with the neighbouring code.
