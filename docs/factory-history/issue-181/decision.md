ESCALATE

## Summary
- The Siigo client, its configuration and the smoke script are done, and nothing in the app calls them yet.
- Both reviews pass in round 2, CI is green and the branch has no conflicts.
- One effect on production: Sentry errors of the whole app will show their stack trace without variable values.
- The smoke script ran once against the live Siigo account by mistake. It only signed in and read the document types.

## Why
Every criterion is met and no defect is known. It isn't a plain "merge" because it adds environment variables and changes what Sentry receives for the whole app, which goes past the original scope, so a person should agree to both.

## Acceptance criteria
I ran the four test files again on the final commit: 76 tests pass.
1. Token cached and renewed near expiry: met, `TestToken`
2. One renewal and one repetition after a `401`: met, `TestToken`
3. A `400` becomes `SiigoError`: met, `TestErrors`
4. Outages become `SiigoUnavailable` after one attempt: met, `TestErrors`
5. Missing credentials: met, `TestErrors`
6. Shared time budget: met, `TestBudget`
7. No secret or document number in logs or errors: met, `TestSecrets`; Sentry events are covered by `tests/core/test_error_reporting.py`, which fails with Sentry's default options
8. Idempotency key: met, `TestCreate`
9. Exact lookups over every page: met, `TestLookups`
10. Redirects not followed: met, `TestHttp`
11. Flags and product table: met, `tests/core/test_siigo_config.py`
12. Smoke check: met, `TestSmoke`
13. Five names without values in `.env.example`: met, checked with `grep`

## For the human
Recommendation: don't merge yet

Merge once you agree with these two points:
1. **Sentry.** Errors lose the values of local variables, for every screen and not only Siigo. Without this, a Siigo outage could send the access key or a customer's document number to Sentry. See `app/shared/error_reporting.py`.
2. **Environment variables.** Five new optional ones. Nothing has to be added to `ENV_FILE_B64` for this deploy; the app runs without them.

For your information, the smoke script's run on the live account made two requests, `POST /auth` and `GET /v1/document-types?type=CC`. It passed: type 74172 has manual numbering.

For later tasks: convert `Decimal` amounts before sending them, and don't log the text of a `SiigoError`, which may quote customer data.
