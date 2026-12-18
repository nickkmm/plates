VERDICT: PASS

## Summary
- Adds the Fotos, Firma and Confirmación steps, the one-shot XHR submission with progress, Turnstile and the received page to the Next public form.
- Serves `/declaracion` from Next (rewrite, three security headers, nginx route file, login-redirect exemption). The Jinja route, its templates and their tests are deleted.
- The legal text is now a JSON file checked against the PDF text in both directions. Submission checks from the deleted web tests moved to `tests/api/test_declaration_submission.py`.
- I read the submission flow, form token timing, attachment store, photo preparation, error mapping, Flask and nginx changes. They match the spec. `checks.md` shows 2708 tests passing.

## Findings
None.

## Notes
- I did not re-run the frontend suites or e2e; I relied on build.md and checks.md for them.
- `app/web/app.py` has one docstring line that now runs past the neighbouring wrap width (the CSRF paragraph). Cosmetic only.
- build.md says the throwaway database `plates_e2e_69` was left behind. Drop it by hand.
