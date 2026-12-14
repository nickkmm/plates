STATUS: READY

# Build: Finish the roles and permissions API

## Summary
- Adds `GET /api/permissions`, `POST /api/roles` and `GET/PATCH/DELETE /api/roles/{name}` to `app/auth/roles_api.py`, all behind `users.manage`, `no-store`; `GET /api/roles` unchanged.
- Reuses the `app/auth/service.py` role rules; new `validate_permission_codes` refuses unknown codes (`clean_permissions` untouched).
- PATCH that changes a role's permission set revokes every holder's refresh tokens in the same transaction.
- Tests for every endpoint, regenerated `openapi.json` and `schema.d.ts`, docs updated. Draft PR #240.

## Changes
- `app/auth/roles_api.py`: second blueprint `permissions_bp` (`/api/permissions`, tag `permissions`); roles POST/GET-one/PATCH/DELETE following the users API pattern (bodies declared for the contract only, hand validation, `invalid_body`/`invalid_fields`/409 codes, `UniqueViolation` and `ForeignKeyViolation` mapped, write logging `role created|updated|deleted: by=... role=...`); admin detail lists every `PERMISSION_CODES`; revocation via `list_users_with_role` + `refresh_tokens.revoke_user` before the commit. Module docstring rewritten.
- `app/auth/schemas.py`: `RoleDetail`, `RolePath`, `RoleCreate`, `RoleUpdate` (strict, extra forbidden), `PermissionOut`, `PermissionList`.
- `app/auth/service.py`: `MSG_INVALID_PERMISSION` "Elige un permiso válido." and `validate_permission_codes(conn, codes)`.
- `app/web/app.py`: registers and CSRF-exempts `permissions_bp`; module map updated.
- `app/auth/repository/roles.py`: docstring only.
- `tests/api/test_roles_api.py`: extended to cover all six endpoints, revocation, logging, access.
- `tests/core/test_user_admin.py`: `TestValidatePermissionCodes`.
- `tests/api/test_openapi.py`: expected operations and FieldErrorResponse 400s for the new endpoints (required: the contract test lists every operation).
- `openapi.json`, `frontend/src/lib/api/schema.d.ts`: regenerated.
- `docs/WEB.md`: "Roles endpoints" rewritten as a six-row table with every status, code and message; "Revocation" covers role permission changes. `docs/MIGRATION_PLAN.md` phase 4 step 4 names #136.

## Acceptance criteria
1. [x] `GET /api/permissions` equals `list_permissions` in order, first `orders.capture` "Registrar y editar órdenes": `TestPermissions::test_lists_the_catalog_in_display_order` passes.
2. [x] `GET /api/roles/production` (system, label, user count, sorted codes), `admin` every `PERMISSION_CODES` even with a row deleted, `nope` 404: `TestDetail` passes.
3. [x] POST `"  Bodega "` with a duplicated code: 201, `custom_` name, `Bodega`, `is_system: false`, `user_count: 0`, `["inventory.manage"]`, stored: `TestCreate::test_creates_a_custom_role` passes.
4. [x] Blank / 61-char label, `[]`, `["nope.code"]` (nothing written), `producción` 409 `role_label_exists`, for POST and PATCH: `TestCreate`/`TestUpdate` `test_bad_label`, `test_no_permission`, `test_unknown_permission_*`, `test_duplicate_*` pass.
5. [x] `invalid_body` for non-object, missing key, wrong type, unknown key, explicit null: `test_invalid_body` (POST 8 cases, PATCH 7 cases) pass.
6. [x] admin PATCH 409 `admin_role_read_only` unchanged; production permissions change 200; production different label 400 "No se puede cambiar el nombre de un rol del sistema."; same label accepted; custom role changes both; `nope` 404: `TestUpdate` passes.
7. [x] DELETE custom 204 and gone; production 409 `system_role`; held custom 409 `role_in_use`; FK race 409 `role_in_use`; unknown 404: `TestDelete` passes.
8. [x] Holder on a second client: after PATCH of permissions, refresh 401 and fresh login returns the new set: `TestRevocation::test_permission_change_ends_the_holders_refresh` passes.
9. [x] `{}`, label-only and same-set PATCH keep refresh 200; other users unaffected: `TestRevocation` passes.
10. [x] 401 without token, 403 for `produccionuser` on all six, `missing_requested_with` on the three writes, `no-store` everywhere: `TestAccess` plus header asserts in `_assert_error` and success tests.
11. [x] `openapi.json` has `/api/permissions`, `/api/roles/{name}` get/patch/delete and post on `/api/roles`: `tests/api/test_openapi.py` passes; `npm run gen:api:check` prints "src/lib/api/schema.d.ts matches openapi.json."
12. [x] `docs/WEB.md` "Roles endpoints" documents all six endpoints, the "no API yet" sentence is gone, "Revocation" mentions role permission changes; `docs/MIGRATION_PLAN.md` names #136 (read the files).

## Validation
- `factory/bin/gate 043-add-the-roles-and --quick tests/api/test_roles_api.py tests/core/test_user_admin.py tests/web/test_role_admin.py tests/api/test_users_api.py`: PASS (184 passed).
- `factory/bin/gate 043-add-the-roles-and --quick tests/api/test_openapi.py tests/api/test_roles_api.py tests/core/test_user_admin.py`: PASS (106 passed), ruff and mypy clean.
- `cd frontend && npm run gen:api && npm run gen:api:check`: PASS. `npm run typecheck`: PASS.
- `ruff check tests/api app/`: PASS.

## Log
### Round 1
Implemented the spec: new endpoints, schemas, service check, app registration, tests, regenerated contract and client, docs. `tests/api/test_openapi.py` lists every operation explicitly, so it was updated for the new paths. No UI work (only the generated `schema.d.ts` changed). Opened draft PR #240.
