STATUS: READY

# Build: Staff create and manage a customer's portal users directly

## Summary
- New `/api/customers/{customer_id}/users` (GET list, POST direct create) and `/api/customers/{customer_id}/users/{user_id}` (PATCH `{"active": bool}`), behind `customers.manage`, in `app/customers/portal_users_api.py`.
- Users writes live in the new `app/auth/portal_accounts.py`; all users / login_attempts SQL stays in `app/auth/repository/`.
- Eligibility rule `portal_ineligibility` (GESTOR/EMPRESA/TRÁNSITO with document type and number) in `app/customers/service.py`.
- Contract regenerated (`openapi.json`, `schema.d.ts`), new API tests, docs updated. Draft PR #280.

## Changes
- `app/auth/repository/users.py`: `create_user` gains `customer_id=None`, `must_change_password=False`; new `list_users_for_customer`.
- `app/auth/repository/login_attempts.py`: new `last_successful_logins(conn, usernames)` (max successful `attempted_at` per username); both re-exported in `repository/__init__.py`.
- `app/auth/portal_accounts.py` (new): `PortalUser`, `list_portal_users`, `create_portal_user` (USERNAME_RE / PASSWORD_MIN_LENGTH with the auth service messages, `customer` role only, flagged, werkzeug hash; `PortalUserValidationError`, `PortalUsernameExistsError`), `set_portal_user_active` (None for users not of this customer; revokes refresh tokens on deactivation). Never commits.
- `app/customers/service.py`: `PORTAL_TYPES`, `MSG_PORTAL_TYPE`, `MSG_PORTAL_DOCUMENT`, `portal_ineligibility(customer)`.
- `app/customers/schemas.py`: `PortalUserOut`, `PortalUserList`, `PortalUserCreate`, `PortalUserUpdate` (strict, forbid), `PortalUserPath`.
- `app/customers/portal_users_api.py` (new): the three endpoints, no-store, hand-validated bodies declared in `components_schemas`, info logs `portal user created/updated` with no secrets. Registered in `app/main.py`.
- `tests/api/test_customer_portal_users_api.py` (new, 17 tests); `tests/api/test_openapi.py`: expected operations and the POST 400 FieldErrorResponse.
- `openapi.json`, `frontend/src/lib/api/schema.d.ts`: regenerated.
- Docs: `docs/WEB.md` (new "Customer portal users endpoints" table), `docs/CUSTOMER_PORTAL.md` (Accounts, API sketch), `docs/DOMAINS.md` (`create_user`, `list_users_for_customer`, new `portal_accounts.py` section with the eligibility rule), `CLAUDE.md` (`app/customers/` bullet), package docstrings of `app/customers` and `app/auth`. `docs/ARCHITECTURE.md` unchanged (it doesn't name the customers modules individually).

## Acceptance criteria
1. [x] GESTOR create answers 201, active, flagged, `last_login_at: null`, DB `customer_id` and roles `["customer"]`: `TestCreate::test_creates_a_flagged_customer_user` passes.
2. [x] Login with `must_change_password: true`, staff endpoint 403, change password, `/me` false, list shows non-null `last_login_at`: `TestCreate::test_created_user_logs_in_and_changes_the_password` passes.
3. [x] EMPRESA without number -> document message; CLIENTE with document and untyped -> type message; no user created: `TestCreate::test_ineligible_customers_are_409` passes.
4. [x] Taken username (portal and `TEST_USERNAME`) -> 409 `username_exists`: `TestCreate::test_taken_usernames_are_409`.
5. [x] `"a"` and short password -> 400 `invalid_fields`; missing key, number, unknown key -> 400 `invalid_body`: `test_bad_fields_are_400_invalid_fields`, `test_bad_bodies_are_400_invalid_body`.
6. [x] List scoped to the customer, ordered by id, 404 for unknown: `TestList` passes.
7. [x] Deactivate -> 200 `active: false`, old refresh cookie fails with 401, login fails; reactivate allows login: `TestUpdate::test_deactivate_revokes_and_reactivate`.
8. [x] 404 for another customer's user, staff id, unknown id; 400 for `{}`, `{"active": "no"}`, `{"active": null}`: `TestUpdate` passes.
9. [x] 401 / 403 `forbidden` (production) / 403 `portal_user` / 403 `missing_requested_with`, all with no-store: `TestAccess` passes.
10. [x] `openapi.json` has both paths, `schema.d.ts` contains `PortalUserOut` (grep: 5 hits); `test_openapi.py` passes; `npm run gen:api:check`: "src/lib/api/schema.d.ts matches openapi.json."
11. [x] `grep -rn "FROM users\|INTO users\|UPDATE users\|login_attempts" app/customers` exits 1 with no output.
12. [x] `docs/WEB.md` and `docs/CUSTOMER_PORTAL.md` describe the three endpoints; `CLAUDE.md` names `portal_users_api.py`.

## Validation
- `factory/bin/gate 080-create-portal-accounts-direct --quick tests/api/test_customer_portal_users_api.py tests/api/test_portal_accounts.py tests/api/test_openapi.py tests/api/test_users_api.py`: ruff and mypy pass; all new, portal-account and users tests pass (the 2 openapi failures were the expected-operations lists, then fixed).
- `gate --quick tests/api/test_openapi.py` after the fix: PASS (12 passed).
- `npm run gen:api` and `npm run gen:api:check` in `frontend/`: pass.
- No UI: no screen changes, so no dev server or browser check.

## Log
### Round 1
Implemented spec.md: auth-side portal account functions and SQL, customers eligibility rule, the new blueprint and models, tests, contract regeneration and docs. Opened draft PR #280.
