ESCALATE

## Summary
- Adds `GET /api/permissions` and `POST /api/roles`, plus `GET/PATCH/DELETE /api/roles/{name}`, in `app/auth/roles_api.py`. Every endpoint is behind `users.manage` and sends `no-store`. `GET /api/roles` is unchanged.
- It reuses the role rules in `app/auth/service.py`. The one new rule, `validate_permission_codes`, answers 400 for an unknown permission code instead of dropping it.
- A PATCH that changes a role's permission set revokes every holder's refresh tokens in the same transaction.
- Round 1: the gate passed (2167 tests, ruff and mypy clean). The code and security reviews both passed with no findings.
- I escalate because the change touches user roles, permissions and session revocation, which this project always sends to a person.

## Why
All 12 spec criteria are met, the gate passed and both reviews passed. The change stays inside intake's Scope: no migration, no environment variable, no deploy config and no new dependency. But it changes who can grant which permissions and when sessions end. The project rules say a person must check changes to user roles and permissions before merging. The spec also flags one assumption for a human to decide: whether to revoke sessions or let the next refresh pick up the change.

## Acceptance criteria
1. `GET /api/permissions` returns the catalog in order: met (`TestPermissions` passes; the code calls `repository.list_permissions`).
2. Role detail for production, admin and an unknown name: met (`TestDetail`). I checked `_role_detail`: for admin it returns sorted `PERMISSION_CODES`.
3. POST creates a `custom_` role with a trimmed label and deduplicated permissions: met (`TestCreate::test_creates_a_custom_role`).
4. Label, empty, unknown and duplicate checks on POST and PATCH: met (TestCreate and TestUpdate). I checked the order in `_check_role`: unknown codes first, then `clean_permissions` and `validate_role`.
5. `invalid_body` cases, including an explicit null on PATCH: met (`test_invalid_body`; `update_role` refuses any `None` value).
6. PATCH rules: admin answers 409, system roles keep their label, custom roles can change both, unknown names answer 404: met (`TestUpdate`, and I read the code).
7. DELETE: 204, then 409 `system_role` and `role_in_use` (including the ForeignKeyViolation race), and 404: met (`TestDelete`).
8. A permission change revokes the holders' refresh tokens, and the next login returns the new set: met. I checked `update_role`: it compares the sets and calls `revoke_user` for each holder before `conn.commit()`. `TestRevocation` passes.
9. A label-only PATCH or `{}` keeps refresh working: met (`TestRevocation`; the sets are equal, so nothing is revoked).
10. 401, 403, `missing_requested_with` and `no-store`: met (`TestAccess`). The `after_request` hook covers both blueprints.
11. `openapi.json` and `schema.d.ts` regenerated: met (`test_openapi.py` passes; build.md reports that `gen:api:check` passes).
12. Docs: met. `docs/MIGRATION_PLAN.md` names #136 (I read the diff), and `docs/WEB.md` "Roles endpoints" and "Revocation" are updated.

## For the human
Recommendation: don't merge yet. The change is clean and fully tested, but it touches user roles, route permissions and sessions, so you need to check it before merging. If the checks below look right to you, it is fine to merge.

What I need from you:
1. **Revoke or refresh (product/security call; see the Assumptions in spec.md).** When an admin changes a role's permissions, everyone who holds that role is signed out on their next refresh (within 5 minutes) and has to log in again. The issue's wording ("the next refresh carries the new permission set") could also mean updating their permissions silently, without signing them out. Confirm that signing them out is what you want.
2. **API behaviour that differs from the Flask screen on purpose.** An unknown permission code answers 400 instead of being dropped. A different label on a system role answers 400 instead of being ignored. A PATCH on admin answers 409. Confirm these are fine.
3. **Existing trust model, not made worse.** A holder of `users.manage` can create a role with every permission, including `users.manage` itself. The Flask screen already allows this. Keep `users.manage` for admins only.
4. **Minor, not blocking (code review note).** `PATCH /api/roles/{name}` checks the body before the role lookup. An unknown role sent with a malformed body therefore answers 400 instead of 404, and admin sent with a malformed body answers 400 instead of 409. The spec asked for 404 first.

Files to look at:
- `app/auth/roles_api.py`: `update_role` (revocation and system-role rules) and `delete_role`
- `app/auth/service.py`: `validate_permission_codes`
- `app/web/app.py`: `permissions_bp` registration and CSRF exemption
- `tests/api/test_roles_api.py`: `TestRevocation` and `TestAccess`
- `docs/WEB.md`: "Roles endpoints" and "Revocation"
