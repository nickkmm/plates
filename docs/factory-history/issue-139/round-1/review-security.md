VERDICT: PASS

## Summary
- Adds four read-only GET endpoints under `/api/declarations/{id}/` (stored files, card photos, generated PDF, photos ZIP) that serve ID photos, signatures and notarized PDFs.
- Access is gated twice: `permission_required("declarations.review", "production.view")` (401/403 JSON), then the pure `service.may_download` rule. `production.view` alone gets only the cedula and card photos of a linked declaration, and a 404 identical to "unknown" for everything else, so it can't probe which declarations exist.
- The download helpers (FILE_KINDS, CARD_PHOTO_SIDES, ZIP build, signature read, PDF build) moved to `service.py` unchanged. The Jinja routes keep their permissions, and production's linked-order and ID-photo-only checks are untouched.
- File serving still goes through `send_stored_file` / `resolve_upload_path`: path params are plain strings mapped through fixed dicts, never used as paths, and `int` converters on the ids. No SQL, schema or secrets changes.
- The tests cover the full access matrix: 401, 403, production 404s on unlinked and private files, card-of-another-declaration 404, `no-store` and `nosniff`.

## Findings
None.

## Notes
- `app/declarations/api.py:57` `_may` runs only after the declaration lookup, and every "not allowed" answer is the generic `not_found`. The only distinct code, `pdf_not_available`, is reached after `may_download` passed, so a production-only user can't use it to tell existing and pending declarations apart (tested by `test_production_gets_not_found_for_a_pending_pdf`).
- The blueprint is CSRF-exempt and needs no `X-Requested-With`. That is acceptable because all four routes are side-effect-free GETs. A cross-site page could still embed them as `<img>`/links with the user's cookie, but it can't read the bytes cross-origin, and the Jinja downloads already have the same exposure (pre-existing; it depends on the access-token cookie's SameSite setting).
- The 404 bodies are the generic JSON error shape with no declarant data, and nothing new is logged, so no personal data leaks into logs or Sentry from this change.
- No new dependencies. No `.env`, keys, `dozzle_users.yml`, `data/` or `*.xlsx` files in the diff.
