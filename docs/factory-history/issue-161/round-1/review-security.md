VERDICT: PASS

## Summary
- Reviewed by reading the diff and the code it relies on: the two public endpoints, the shared pipeline in `submission.py`, the validation refactor, the API plumbing and the proxy config. No tests were run in this review.
- The API runs the same checks as `/declaracion`, in the same order: honeypot, signed token, Turnstile, per-IP limit, card bound, upload checks, validation.
- It only offers options and an insert. The 201 is always `{"received": true}`, so status, alerts and other customers' data are not revealed.
- The Flask-WTF exemption is replaced by the `X-Requested-With` check, which runs before the view. The HTML route still checks its CSRF token by hand.
- No blocking problems, and no new dependencies, secrets or schema changes found.

## Findings
None.

## Notes
- Both routes count the limit from the same stored declarations, so the API does not give an IP a second quota. As before, only stored submissions count: refused attempts are bounded by Turnstile, not by the limit, and concurrent requests can slightly exceed 20.
- Pre-existing: the file-saving step runs outside the `try` that cleans up, so an unexpected disk error (not an `UploadError`) part way through could leave already stored photos behind. Moving `_save_files` inside a cleanup block would close it for both routes.
- Pre-existing: a failed save is logged with `logger.exception`, and `sentry_sdk.init` in `app/web/app.py` sets no scrubbing or `include_local_variables=False`. Stack locals (the declaration input) and database error detail could therefore reach Sentry with personal data. The new route shares this path; worth a separate issue.
- `TURNSTILE_BYPASS=1` disables the Turnstile check on both routes; it must stay unset in production, as today.
