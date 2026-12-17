VERDICT: PASS

## Summary
- The staff Jinja routes are gone and the Next `/declarations` screen uses only the existing `/api/declarations` endpoints, each still behind its server-side permission check.
- The only API change is `cards.plate_types` (the vehicle type), on a list that already needs `declarations.review`; no new personal data is exposed.
- Declarant-supplied text is rendered as React text, file URLs come from the API, and no raw HTML is used.
- The nginx redirects are relative and accept only digits for the id, so there is no open redirect or header injection.
- No secrets, real customer data or new dependencies in the diff. This was a code read; I did not run the test suite.

## Findings
None.

## Notes
- Access control: list, detail and PATCH need `declarations.review`. The downloads still go through `service.may_download`, so `production.view` alone keeps its narrower access. The client check in `declarations-screen.tsx` only decides what to show, and the sidebar count makes no request without the permission.
- CSRF: the retired form tokens are replaced by the `X-Requested-With` check in `app/shared/api.py`, which `frontend/src/lib/api/client.ts` sends.
- The path traversal, all-or-nothing approval and production-role refusal cases were moved to `tests/api/test_declarations_api.py`.
- Pre-existing, not made worse in kind: the search text (`q`, possibly a name or ID number) travels in the query string, so it can reach the nginx access log. The retired page did the same. The new screen searches as the user types (300 ms debounce) and refetches every 30 s, so more such lines are written. Consider dropping query strings from the access log in a separate issue.
- `A` approves at once with no undo. It is ignored in inputs and dialogs and with modifier keys; this is the spec's decision, not a security problem.
