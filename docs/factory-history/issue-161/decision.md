ESCALATE

## Summary
- Adds `GET /api/public/declaration-form` and `POST /api/public/declarations`, with no login, for the future Next.js form.
- The submission pipeline moved to `app/declarations/submission.py`; `/declaracion` and the API both run it.
- The gate and both reviews passed in round 1, and the PR's CI is green. I found no defect in the change.
- Recommendation: don't merge yet. The change touches the public form's protections, so this project requires a person to check it first.

## Why
All 14 acceptance criteria are met and the change stays inside intake's Scope. It still escalates because it adds an anonymous write endpoint that takes identity photos, and it moves the code that protects the live `/declaracion` form. Merging deploys both to production.

## Acceptance criteria
I ran five test files against Postgres (the new API tests, `test_public_declaration.py`, `test_declarations.py`, `test_public_routes.py` and `test_openapi.py`): 328 passed. "Test" below means a test I read in `tests/api/test_public_declaration_api.py` and that passed in that run.

1. GET returns the options, a valid token and the site key: met (test).
2. 503 without both Turnstile keys, on GET and POST: met (test, which also compares the page).
3. A two-card submission is stored; flagged and honeypot answers are identical: met (test compares status, body and headers).
4. Token and Turnstile refusals, with the real IP sent to Turnstile: met (test).
5. 429 after 20 stored submissions from one IP, other IPs unaffected: met (test with real rows).
6. Each validation rule under its field, cards by posted index: met (test; I also compared the old and new rules in the `service.py` diff, and the messages and their order are the same).
7. Upload errors under their fields, no files left: met (test).
8. No cards, too many cards and GESTOR: met (test).
9. 13 MB accepted, over 40 MB answers a JSON 413: met (test).
10. 403 without the header, one retry, clean 500, security headers: met (test).
11. Existing HTML and core tests pass with no weakened assertion: met. The `tests/web/test_public_declaration.py` diff changes only the docstring, the imports and the stub. I did not rerun `test_csrf.py` or `test_declaration_template.py` myself; the full gate run covers them.
12. No duplicated pipeline step: met (read both route files).
13. Contract and public-route tests pass: met in my run. `gen:api:check` is the builder's result; I did not rerun it.
14. Docs describe both endpoints, and the open question is now under "Decided questions": met (read the diff).

## For the human
Recommendation: don't merge yet

This is the required check for the public declaration form, not a defect. Merge once you have confirmed these:

1. **The live form still works.** Run the branch locally, open `/declaracion`, submit one valid declaration and one with a missing field. The confirmation page and the Spanish errors should look as they do today. I checked this through tests and code only, not in a browser.
2. **You accept a 201 without a declaration number.** The issue asked for one. Intake left it out because today's page shows none and a number would let a bot detect the honeypot. The API answers only `{"received": true}`.
3. **Production settings.** `TURNSTILE_BYPASS` must stay unset. If both Turnstile keys are set there, the new API is live as soon as this deploys, before any Next.js screen uses it.

Files to look at:
- `app/declarations/submission.py`: `submit_form`, the order of the protections.
- `app/declarations/public_api.py` and `app/declarations/public_routes.py`: the two callers.
- `app/declarations/service.py`: `declaration_errors`.
- `app/web/app.py`: the API is exempt from the CSRF token and relies on `X-Requested-With`.

The `deploy/nginx/nginx.conf` change is one file path in a comment. There is no migration, dependency or environment variable change.

Two problems that `/declaracion` already has, and that the new endpoint now shares. Neither blocks this PR, but each deserves a follow-up issue:
- An unexpected disk error while photos are being stored can leave identity photos behind, because `_save_files` runs outside the cleanup block.
- The security review notes that a failed save is logged with its exception and Sentry has no scrubbing configured, so personal data could reach Sentry.
