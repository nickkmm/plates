# Public declaration form API

> Issue #161: Add the public declaration form API

## Summary
- Adds `GET /api/public/declaration-form` and `POST /api/public/declarations`, with no login, so the Next.js form can replace `/declaracion` later.
- The submission pipeline moves out of `public_routes.py` into one shared module that both the HTML route and the API call, so the protections can't drift apart.
- Validation errors gain a form field key (cards by the index the browser sent); the Spanish messages don't change.
- The 201 body is the same for approved, held and honeypot submissions. It has no declaration number, as intake decided.
- No change to limits, upload caps, legal text, the database or the HTML form's behaviour.

## Context

### Today's form
- `app/declarations/public_routes.py` holds everything for `GET/POST /declaracion`: `_form_enabled`, `_render_form` (form options), form parsing (`_card_indices`, `_person`, `_build_card`, `_build_input`, `_sticky_form`), file saving and cleanup (`_save_files`, `_delete_files`), `_submit` (one `UniqueViolation` retry), the `_ERR_*` messages, `MAX_REQUEST_BYTES` (40 MiB) and `MAX_SUBMISSIONS_PER_IP_PER_HOUR` (20).
- POST order today: availability, body cap raised, CSRF by hand, honeypot, form token, Turnstile, rate limit, card count, GESTOR rejection, build input and save files, `validate_declaration`, submit.
- `app/declarations/antispam.py` has the token, honeypot, Turnstile, `client_ip` and `is_rate_limited` helpers.
- `app/declarations/service.py`: `validate_declaration(inp)` returns `list[str]`, with card messages prefixed `Tarjeta N: ` (N is the 1-based position, not the browser's index). `_validate_person` and `_validate_card` build those strings. `tests/core/test_declarations.py` calls it heavily. The policy and marketing constants are here too.
- `app/shared/uploads.py`: `save_photo` and `save_signature_png` raise `UploadError` with a Spanish message. The public form's signature is a PNG data URL in a text field, not a file.

### API patterns to reuse
- `docs/WEB.md`, "Domain API pattern", and `app/declarations/api.py` (`APIBlueprint`, `after_request` headers, `responses={...}`).
- `app/production/api.py`, `_DELIVERY_BODY`: a multipart body declared for the contract only and read by hand.
- `app/shared/api.py`: `error_response`, `field_error_response` (400 `invalid_fields`, one message per field) and the `X-Requested-With` check, which runs before the view. `HTTP_ERRORS` has no 413.
- `app/web/app.py` sets the global 12 MB body cap and registers and CSRF-exempts each API blueprint.

### Tests that will notice the change
- `tests/web/test_public_declaration.py` and `tests/web/test_csrf.py` (which uses its `stub` fixture) monkeypatch names on `public_routes`.
- `tests/web/test_public_routes.py` lists every public rule in `PUBLIC_RULES`.
- `tests/api/test_openapi.py` pins the operations, the `FieldErrorResponse` statuses and the set of documented 4xx statuses.
- `tests/api/conftest.py`'s `client` keeps CSRF on, which proves the exemption.

## Requirements

### Shared pipeline
1. One module in `app/declarations/` (suggested: `submission.py`) holds what both routes need: the availability check, the form options, parsing, file saving and cleanup, the anti-spam and validation steps from honeypot to submit, the limits and the `_ERR_*` messages. It returns an outcome (accepted, or refused with status, code, message and field errors) and renders neither HTML nor JSON. Neither route keeps its own copy of a step.
2. Each route still does these itself, before calling the pipeline: the availability answer and raising `request.max_content_length` to `MAX_REQUEST_BYTES` before the form is read. The HTML route also keeps its manual `csrf.protect()` between the cap and the honeypot.
3. `GET/POST /declaracion` behaves exactly as today: same statuses, messages and their order, sticky values, headers, logs, file cleanup and retry.

### Field errors
4. The service exposes validation errors as structured items (form field, card position or none, message). `validate_declaration(inp) -> list[str]` stays and returns the same strings in the same order, derived from those items. There is one set of rules, not two.
5. Field keys are the names the form posts:
   - `acting_as`, `declarant_<person field>`, `declarant_id_front`, `declarant_id_back`, `signature`, `accept_terms`, `accept_data_policy`, `marketing_consent`.
   - `card_<i>_<leaf>`, where `<i>` is the index the browser sent (sparse indices kept) and `<leaf>` is `plate_number`, `transit_license`, `vehicle_type`, `registered_in`, `reason`, `plate_quantity`, `front`, `back` or `used_plates`. A repeated plate or licence goes on the later card.
   - `cards`: the general key, for no cards and for more than `MAX_CARDS`.
6. Messages in `fields` are the same strings the HTML form shows, including the `Tarjeta N: ` prefix. When a field has several errors the first one wins, and upload errors come before validation errors, so a bad photo reports why it is bad and not that it is missing.

### `GET /api/public/declaration-form`
7. Answers **200** with a Pydantic model containing:
   - `form_token` (fresh from `issue_form_token`) and `turnstile_site_key` (`null` when not set, as under `TURNSTILE_BYPASS`);
   - `document_types`, `reasons`, `vehicle_types` (without `ORNAMENTAL`), `max_plates_by_type` and `max_cards`;
   - `data_policy`: `title`, `paragraph_1`, `paragraph_2_parts`;
   - `marketing`: `statement`, `choice_yes`, `choice_no`.

   Every value comes from the existing constants, unchanged.
8. Answers **503** `unavailable` exactly when `/declaracion` shows `declaration_unavailable.html`. The Spanish message reuses that page's wording.

### `POST /api/public/declarations`
9. It lives with the GET in `app/declarations/public_api.py`: an `APIBlueprint` with prefix `/api/public`, models in `schemas.py`, registered and CSRF-exempted in `app/web/app.py`. It takes the same multipart field names and files as `POST /declaracion`, without `csrf_token`.
10. Refusals, in today's order of checks. Messages are today's constants unless noted:

| Case | Status | Code | Message / fields |
|---|---|---|---|
| No `X-Requested-With` | 403 | `missing_requested_with` | shared check, no exemption |
| Form not configured | 503 | `unavailable` | as requirement 8 |
| Body over 40 MiB | 413 | `payload_too_large` | `_ERR_TOO_LARGE` |
| Bad, missing, too fast or expired token | 400 | `invalid_form_token` | `_ERR_TOKEN` |
| Turnstile fails | 400 | `turnstile_failed` | `_ERR_TURNSTILE` |
| 20 submissions from the IP in the last hour | 429 | `rate_limited` | `_ERR_RATE_LIMIT` |
| Too many cards, or none | 400 | `invalid_fields` | `fields.cards` |
| `acting_as` is GESTOR | 400 | `invalid_fields` | `fields.acting_as` = `_ERR_NOT_FOR_GESTOR` |
| Upload or validation errors | 400 | `invalid_fields` | every bad field at once |
| Saving fails | 500 | `internal_error` | `_ERR_GENERIC`; exception logged |

11. A refusal leaves no stored file and no database row. The `UniqueViolation` retry stays at one.
12. Success is **201** with the fixed body `{"received": true}`. A honeypot hit answers the same status, body and headers and stores nothing. No response carries a declaration id, status or flag; those only go to the log, without personal data, as today.
13. Both endpoints send today's page headers on every response, errors included: `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `X-Frame-Options: DENY`.

### Contract, tests and docs
14. The contract documents every status above and the multipart body, including the `card_<i>_*` names (a description plus additional properties is enough, since the index varies). Regenerate `openapi.json` and `frontend/src/lib/api/schema.d.ts`. Update the expectations in `tests/api/test_openapi.py`.
15. Add both rules to `PUBLIC_RULES` in `tests/web/test_public_routes.py`.
16. Add `tests/api/test_public_declaration_api.py`, porting the cases of `tests/web/test_public_declaration.py` that apply to an API. Add unit tests for the field keys in `tests/core/test_declarations.py`.
17. Existing HTML tests keep their assertions. Only fixtures, imports and monkeypatch targets may change to follow moved names.
18. Docs:
    - `docs/WEB.md`: an endpoint section under "API"; "Public routes"; the codes and the `rate_limited` "nothing raises it yet" note under "JSON API"; and the constant's location under "Public declaration form".
    - `docs/MIGRATION_PLAN.md`: replace the "Public declaration form" open question with the decision (same domain, protected by Turnstile plus the form token, with the honeypot and rate limit kept).
    - `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/DOMAINS.md`, and the docstrings of `app/web/app.py` and `app/declarations/__init__.py`: name the new modules.
    - The comment in `deploy/nginx/nginx.conf`: only its file path, if `MAX_REQUEST_BYTES` moves.
19. The PR description lists the improvements made beyond the issue, each with its reason, or says there were none.

## Acceptance criteria
Criteria 1 to 10 are verified by tests in `tests/api/test_public_declaration_api.py`, run with `pytest tests/api/test_public_declaration_api.py` against the local Postgres, using the anonymous client with CSRF on.

1. GET with `TURNSTILE_BYPASS=1` answers 200 with a token `verify_form_token` accepts once it is old enough, and options equal to the constants; `vehicle_types` has no `ORNAMENTAL`. With both Turnstile keys set, `turnstile_site_key` is the site key.
2. With no keys and no bypass, or with only one key, GET and POST answer 503 `unavailable` as JSON, and POST stores nothing.
3. A valid two-card POST answers 201 `{"received": true}` and stores one `pending_review` declaration with two cards and its files. A flagged declaration (a recently made plate) and a honeypot hit return the same status and body bytes; the honeypot stores no row and no file.
4. A missing, garbage, too fast or expired token answers 400 `invalid_form_token`. A failed Turnstile check answers 400 `turnstile_failed`, and `verify_turnstile` receives the `X-Real-IP` address.
5. With 20 recent submissions from an IP, the next answers 429 `rate_limited` with today's message; with 19 it is accepted; another IP is unaffected.
6. Each validation rule reachable from the public form answers 400 `invalid_fields` with its message under the key in requirement 5. With cards posted as indices 0 and 2, an error on the second card is under `card_2_...` and its message starts with `Tarjeta 2: `.
7. A non-image photo, a photo over 5 MB and a bad signature each report the upload message under their own field, and the uploads directory ends empty.
8. No cards and `MAX_CARDS + 1` cards answer 400 with `fields.cards`; `GESTOR` answers 400 with `fields.acting_as`. Nothing is stored.
9. A 13 MB body is accepted. A body over 40 MiB answers 413 `payload_too_large` as JSON with today's message.
10. POST without `X-Requested-With` answers 403 `missing_requested_with`. One `UniqueViolation` is retried and succeeds; a persistent failure answers 500 `internal_error` with `_ERR_GENERIC`, no exception detail and no files left. The four headers of requirement 13 are on the 200, 201, 400, 413, 429 and 503 answers.
11. `pytest tests/web/test_public_declaration.py tests/web/test_csrf.py tests/web/test_declaration_template.py tests/core/test_declarations.py` passes, and `git diff origin/main -- tests/web tests/core` shows no weakened or removed assertion.
12. Reading `app/declarations/public_routes.py` and `public_api.py` shows no duplicated pipeline step: both call the shared module.
13. `pytest tests/api/test_openapi.py tests/web/test_public_routes.py` passes, and `npm run gen:api:check` in `frontend/` passes.
14. `docs/WEB.md` describes both endpoints with their statuses and codes, and `docs/MIGRATION_PLAN.md` no longer lists the public declaration form as an open question.

## Out of scope
- The Next.js form screens, any hand-written front-end code, and removing or redirecting `/declaracion`.
- A declaration number or any reference in the 201.
- Changes to the rate limit, upload caps, token ages, Turnstile rules, legal text or existing Spanish messages.
- A public endpoint for gestores, or offering `GESTOR` or document relations as options.
- Schema migrations, nginx behaviour and the global body cap.
- A global 413 entry in `HTTP_ERRORS` for other API routes.

## Assumptions
- **No declaration number in the 201**, although the issue asks for one: intake's scope is binding, today's page shows none, and a number would expose the honeypot.
- **Body `{"received": true}`**: intake asks for a generic body without naming one; this has no copy to maintain and no `status` field.
- **`turnstile_site_key` is `null` when unset**: it tells the client clearly not to draw the widget; the HTML page passes an empty string.
- **Separate codes for token and Turnstile failures**: the client must fetch a new token for one and reset the widget for the other. The messages already tell them apart, so nothing new is revealed.
- **`Tarjeta N: ` stays in field messages**: intake says the messages stay the same, and it keeps one set of strings.
- **413 is handled on the new blueprint**, as `public_routes.py` does today: the message talks about photos, so it doesn't fit other API routes.
- **The options leave out the `acting_as` choices**: intake lists exactly what `_render_form` passes, and the template hardcodes PROPIETARIO and POSEEDOR.
