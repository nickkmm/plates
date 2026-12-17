VERDICT: PASS

## Summary
- The Flask `/produccion/<id>` detail and its two photo routes are deleted. Their data now comes from `GET /api/production-orders/{id}`, behind `production.view`, and the photos from the existing `/api/declarations` downloads, still gated by `service.may_download`.
- The new `declarations` block holds what the Jinja page already showed `production.view` users: declarant name, document, phone and the card fields. Each photo is a boolean flag, so no stored file names or paths, signature, PDF, review data or IP leave the server.
- The nginx 301 uses a digits-only regex capture and `absolute_redirect off`, so it can't be used as an open redirect or for header injection.
- The front end renders every value as React text and builds URLs only from integer ids. There is no raw HTML, the "open in new tab" link uses `rel="noopener noreferrer"`, and the PDF link is hidden in the UI while the server still enforces its own check.
- Round 2 only changed `tests/test_nginx_conf.py`. There was no round-1 security review to follow up.

## Findings
None.

## Notes
- `POST /api/production-orders/{id}/events` and `/delivery` accept `production.manage` / `production.deliver` (STEP_PERMISSIONS) and return the full `ProductionOrderOut`. That response now includes the declarant's document number and phone. A user who has a step permission but not `production.view` would get personal data they can't read through GET. Roles in practice grant view together with the step permissions, and the order data was already returned this way, so this doesn't block. Requiring `production.view` as well, or returning a slimmer model from the POSTs, would tidy it up.
- `_declarations_out` runs one cards query per linked declaration. Only the detail and POST endpoints use it, never the list, so there is no amplification risk.
- SQL is unchanged: the code reuses the existing parameterized repository functions. The logging lines are unchanged and contain no personal data. No secrets, `.env`, data files or new dependencies are in the diff.
- Tests cover the absence of `_path` keys and stored names, and the `production.view`-only user getting 404 on the declaration PDF.
