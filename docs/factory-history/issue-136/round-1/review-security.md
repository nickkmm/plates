VERDICT: PASS

## Summary
- Adds GET /api/permissions and POST/GET/PATCH/DELETE on /api/roles in app/auth/roles_api.py, every view behind `@permission_required("users.manage")`.
- Writes are CSRF-exempt but covered by the app-wide X-Requested-With check (`app/shared/api.py` `init_api` -> `before_request`), which also applies to the new permissions blueprint.
- Changing a role's permission set revokes every holder's refresh tokens in the same transaction, so stale permissions last at most one 5-minute access token.
- SQL stays parameterized; logs carry only the actor's username and the role name; no secrets, data files or new dependencies.

## Findings
None.

## Notes
- Access control: all six endpoints need `users.manage`; admin is read-only (409), system roles can't be renamed or deleted, and unknown permission codes are refused (400) instead of dropped, so a client can't sneak codes past the catalog (the repository also re-checks against PERMISSION_CODES).
- Privilege model (pre-existing, not made worse): a holder of `users.manage` can create a custom role with every permission, including `users.manage`, and assign it. The Flask /usuarios/roles screen and /api/users already allow the same, so this is the existing trust model for that permission; worth keeping `users.manage` admin-only.
- Revocation covers every holder (active or not), including the acting user when they hold the edited role; a label-only PATCH revokes nothing, which is correct since permissions don't change.
- Input: bodies are strict Pydantic models with extra keys forbidden, explicit nulls refused, label length enforced by `service.validate_role` (1..60). The permissions list has no size cap, but it is only checked in memory against the catalog and deduped before writing, behind an authenticated admin-level permission; not a concern.
- Errors return fixed Spanish messages and codes; no internal errors or ids beyond the role name are leaked. UniqueViolation/ForeignKeyViolation races map to 409.
