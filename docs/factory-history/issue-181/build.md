STATUS: READY

# Build: Siigo client, configuration and errors

## Summary
- New `app/siigo/` package: client, configuration and a manual smoke script. Nothing calls it yet.
- Optional idempotency keys, found in Siigo's official docs, close an open question of the plan.
- Any test that reaches Siigo unpatched now fails.
- Round 2: Sentry events no longer carry local variables or outgoing query strings, for the whole app, so a Siigo failure can't leak the access key, the token or a document number.
- **Deviation:** the smoke script ran once against the live account by mistake, because the shell had the credentials set. It is read-only (`POST /auth`, `GET /v1/document-types?type=CC`); nothing was written.

## Changes
- `app/siigo/client.py`: HTTP, token cache, budget, errors, create and lookup functions.
- `app/siigo/config.py`: ids of §2.4 and the two flags.
- `app/siigo/smoke.py`: read-only check.
- `tests/core/test_siigo_client.py`, `tests/core/test_siigo_config.py`: new tests; the HTTP layer runs against a server on 127.0.0.1.
- `tests/conftest.py`: autouse `siigo_offline` fixture. `tests/test_import_boundaries.py`: `siigo` imports only `shared`.
- `pyproject.toml`: `app.siigo.*` strictly typed. `.env.example`: five names.
- `app/shared/error_reporting.py`, used by `app/main.py`: the Sentry options. `tests/core/test_error_reporting.py`: what an event contains.
- Docs: `ARCHITECTURE.md` (Sentry), `SIIGO_INTEGRATION.md`, `DOMAINS.md`, `README.md`, `LOCAL_DEVELOPMENT.md`, `MIGRATION_PLAN.md`, and CLAUDE.md's boundaries.

## Acceptance criteria
1. [x] Token cached and renewed: `TestToken::test_is_reused_between_calls`, `test_is_renewed_under_ten_minutes_before_it_expires`
2. [x] `401`: `test_is_renewed_once_after_a_401`, `test_a_second_401_is_an_error`
3. [x] `400`: `TestErrors::test_a_400_carries_siigos_error`, `test_a_400_of_another_shape_is_still_a_siigo_error`
4. [x] Outages, one attempt: `test_an_outage_is_unavailable_and_never_retried`
5. [x] Missing credentials: `test_missing_credentials_send_nothing`
6. [x] Budget: `TestBudget`
7. [x] No secrets or document numbers: `TestSecrets`, `TestCreate::test_a_customers_name_is_not_logged`
8. [x] Idempotency key: `TestCreate`
9. [x] Lookups: `TestLookups`
10. [x] Redirects: `TestHttp::test_does_not_follow_a_redirect`
11. [x] Flags and products: `tests/core/test_siigo_config.py`
12. [x] Smoke check: `TestSmoke`
13. [x] `.env.example`: five names, no values, seen in the diff

## Validation
- `factory/bin/gate 088-add-the-siigo-client --quick` on the two new files, `test_import_boundaries.py`, `test_email.py` and `test_antispam.py`: PASS, 128 tests. After it only CLAUDE.md was rewrapped.
- Round 2: `--quick` on `test_error_reporting.py`, the two Siigo files, `test_import_boundaries.py`, `test_app.py` and `test_openapi.py`: PASS, 92 tests. With Sentry's default options the four new tests fail, so they do detect the leak.
- `scripts/check_new_comments.py`: no new comments.

## Log
### Round 1
Built the spec. Ran `python -m app.siigo.smoke` expecting "not configured"; the shell had real credentials, so it made the two read-only requests above, which the spec left out of scope. It isn't to be run again in this job.

### Round 2
- Security finding 1 (Sentry events carry the access key, the token and the document number): fixed as asked, with `include_local_variables=False` and a `before_breadcrumb` that drops `http.query`. The tests cover a failed sign-in, a failed write, a failed customer lookup and a later unrelated error. They drop the connection instead of waiting for a timeout; both reach the same `except` in `_exchange`. `docs/ARCHITECTURE.md` is updated.
- Code note on the budget: `docs/SIIGO_INTEGRATION.md` §4.2 now says it is a close limit, not a hard one.
- The PR body now says that Sentry events change for the whole app.
