STATUS: READY

# Build: Users API (`/api/users`)

## Summary
- Adds `GET/POST /api/users`, `GET/PATCH /api/users/{user_id}` and `PUT /api/users/{user_id}/password` behind `users.manage`, all `no-store`.
- Thin layer over `app/auth/service.py`, `app/auth/repository` and `refresh_tokens.revoke_user`, same order and transactions as `admin_routes.py` (unchanged).
- Errors: `invalid_body`, `invalid_fields` (one field mapped from the service message), and 409 `username_exists` / `cannot_deactivate_self` / `cannot_remove_own_admin` / `last_active_admin`.
- Contract (`openapi.json`, `schema.d.ts`), tests and docs updated. Draft PR #238.

## Changes
- `app/auth/users_api.py` (new): the `users_api` APIBlueprint (tag `users`), five routes, `_no_store` after_request, hand-validated bodies declared via `components_schemas` + `openapi_extensions`, message-to-field and message-to-409-code maps, the same log lines as `admin_routes.py`.
- `app/auth/schemas.py`: `ManagedUserOut`, `ManagedUserList`, `UserPath`, `UserCreate`, `UserUpdate`, `PasswordSet` (request models strict + extra=forbid); `UserOut` and login models untouched.
- `app/web/app.py`: import, `csrf.exempt(users_api_bp)`, `app.register_api(users_api_bp)`, docstring entry.
- `openapi.json`, `frontend/src/lib/api/schema.d.ts`: regenerated.
- `tests/api/test_openapi.py`: new operations and the three field-error 400s.
- `tests/api/test_users_api.py` (new): 50+ database tests.
- `docs/WEB.md` (users endpoints table, new error codes, Revocation paragraph), `docs/MIGRATION_PLAN.md` (Phase 4 item 4, #134), `CLAUDE.md` (`app/auth/` bullet).

## Acceptance criteria
1. [x] GET list with the three seeded users and exactly the five keys: `tests/api/test_users_api.py::TestList::test_lists_every_user_by_id` passes.
2. [x] POST creates (201) and the user signs in via `/api/auth/login`: `TestCreate::test_creates_a_user_who_can_sign_in`.
3. [x] 400 `invalid_fields` with exact message for `ab`, `con espacio`, no roles, unknown role, short and mismatched passwords, nothing written: `TestCreate::test_invalid_field_is_400_and_nothing_written` (6 cases).
4. [x] 409 `username_exists` "Ese usuario ya existe." and `invalid_body` for non-object, non-string, unknown key, missing key: `test_existing_username_is_409`, `test_bad_body_is_400_invalid_body`, `test_non_json_body_is_400_invalid_body`.
5. [x] 404 on GET, PATCH and PUT: `TestDetail/TestUpdate/TestPassword::test_unknown_id_is_404`.
6. [x] Self-deactivate and self-admin-removal 409s with messages, nothing written: `test_admin_cannot_deactivate_themselves`, `test_admin_cannot_remove_their_own_admin_role`.
7. [x] `last_active_admin`: `TestUpdate::test_last_active_admin` creates a second admin, signs in as them, then deactivates that second admin in the DB (the access token keeps `users.manage`), so the seeded admin is the only active admin; both deactivating and demoting it answer 409 and nothing changes.
8. [x] PATCH `{"roles": []}`/unknown role -> `fields.roles`; `{"active": "no"}`, unknown key, explicit null -> `invalid_body`: `test_bad_roles_are_400_invalid_fields`, `test_bad_body_is_400_invalid_body`.
9. [x] Refresh answers 401 after role change, deactivation and password set; 200 after a no-op PATCH (`{}` and same values): `TestRevocation`.
10. [x] PUT 204, new password works and old one fails; short/mismatch -> `password`/`password_confirm`: `TestPassword`.
11. [x] No response of any endpoint (success and error) contains `password_hash` or a stored hash: `TestNoHash`.
12. [x] 401 without token, 403 for production, `missing_requested_with` on the three writes, no-store everywhere: `TestAccess` (every `_assert_error` also checks no-store).
13. [x] `user created`/`user updated`/`user password reset` lines: `TestLogging` with `caplog`.
14. [x] `python -m app.openapi_export --check` exit 0; the five operations are in `openapi.json` (`test_contract_has_exactly_the_expected_operations`); `grep -c password_hash openapi.json` = 0; `npm run gen:api:check`: "schema.d.ts matches openapi.json."
15. [x] `grep -n "/api/users" docs/WEB.md docs/MIGRATION_PLAN.md CLAUDE.md` hits WEB.md (table + Revocation), MIGRATION_PLAN.md:260 (#134) and CLAUDE.md:85.

## Validation
- `factory/bin/gate 041-add-the-users-api --quick tests/api/test_users_api.py tests/api/test_openapi.py tests/api/test_auth_api.py tests/web/test_users.py`: ruff, mypy pass; 115 passed.
- `ruff check` on the new test file: pass.
- `python -m app.openapi_export --check`: exit 0.
- `cd frontend && npm run gen:api:check`: pass; `npm run typecheck`: pass.

## Log
### Round 1
Implemented the spec: new `users_api` blueprint, schemas, registration, regenerated contract and typed client, API tests, docs. Note on criterion 7: with two active admins the service's count is 2, so the test deactivates the signing-in second admin in the database after login to make the seeded admin the last active one. `ruff format` was not applied (the repo's checks don't run it and the neighbouring API modules use the same compact call style). Opened draft PR #238.
