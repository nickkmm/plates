DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: yes

## Summary
- Accepted: a JSON version of the public sworn-declaration form (`GET /api/public/declaration-form`, `POST /api/public/declarations`) with every protection `/declaracion` has today.
- One change from the issue: the 201 body will not carry a declaration number. Today's received page shows no number, and the honeypot has to return the same success as a real submission.
- Per-field errors need `validate_declaration`'s plain list of messages turned into field keys (cards by index). That is part of this task.
- The 413 for an oversized upload has to come back as JSON. Today `HTTP_ERRORS` has no 413, so under `/api` it would become a 500.
- High risk: this is the app's only anonymous write endpoint, it takes identity photos, and it applies anti-spam rules.

## Scope
Build, with no login, in `app/declarations/` (a public API module and its schemas):

- **`GET /api/public/declaration-form`** returns a fresh form token (`issue_form_token`), the Turnstile site key and the options the form needs. The options are the same ones `_render_form` passes to `declaration.html` today: document types, reasons, vehicle types (no ORNAMENTAL), the maximum plates per vehicle type, `MAX_CARDS`, the data-policy title and paragraphs, the marketing statement and its yes/no choices. Send the existing constants as they are and write no new legal text. When `_form_enabled()` is false, answer `503` with a JSON error (code `unavailable`) under exactly the conditions where the page shows `declaration_unavailable.html`.
- **`POST /api/public/declarations`** (multipart) takes the same field names, files and order of checks as `POST /declaracion`. The order is: availability 503, then the 40 MiB body cap raised for this route only, then the honeypot, the form token (`verify_form_token`), Turnstile (`verify_turnstile` with `client_ip`), the per-IP rate limit (`429` with today's `_ERR_RATE_LIMIT` message), the card count bound (`MAX_CARDS`, at least one card), the GESTOR rejection, saving files through `app/shared/uploads.py` (deleted again on any failure), `validate_declaration`, and `submit_declaration` with the single UniqueViolation retry. The Spanish messages stay the same as today.
  - Keep the `X-Requested-With` rule (no exemption). The route is exempt from Flask-WTF like the other API blueprints. Send the same no-store and security headers as the HTML page.
  - Errors use the shared `{"error": {code, message, fields}}` shape. Validation and upload errors are keyed by field, with card fields keyed by the index the browser sent (for example `card_2_plate_number`). An error that belongs to no single field goes under a general key. Shared logic should live in the service or a helper so the HTML route and the API don't end up with two copies of the pipeline. The HTML route must keep its current behaviour.
  - An oversized body answers `413` as JSON with today's `_ERR_TOO_LARGE` message.
  - **Success is `201` with a generic body that is the same for approved, `pending_review` and a honeypot hit.** It carries no declaration id, status or flags. This keeps today's privacy rule: the anonymous submitter learns nothing, and a bot can't tell it tripped the honeypot.
- Regenerate `openapi.json` and the typed client. Update `docs/WEB.md` (API section) for the new endpoints. In `docs/MIGRATION_PLAN.md`, record the open question as decided: same domain, Turnstile plus the form token.
- Tests in `tests/api/` that port `tests/web/test_public_declaration.py`: valid submission, each validation error, bad and expired token, honeypot, Turnstile failure, 429, 413, 503, and the missing `X-Requested-With` 403.

Left out: the Next form screens (later tasks), any change to the rate-limit numbers, upload caps or legal text, and a public gestor endpoint.

## Why
`app/declarations/public_routes.py` already holds the whole pipeline, and `app/shared/api.py` already has the JSON error and `field_error_response` helpers. That makes this one PR-sized port, not new business rules. The only gaps are the field mapping (`validate_declaration` in `service.py` returns plain strings) and the missing 413 in `HTTP_ERRORS`. I left the declaration number out of the 201 because `declaration_received.html` shows none and the module's privacy note keeps every outcome detail away from the submitter. If you do want a reference number shown to customers, that can be a follow-up issue.

## Questions
