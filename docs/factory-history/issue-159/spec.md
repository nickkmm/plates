# Staff declarations review API

> Issue #159: Add the staff declarations API

## Summary
- Adds `GET /api/declarations`, `GET /api/declarations/{id}` and `PATCH /api/declarations/{id}` to `app/declarations/api.py`, behind `declarations.review` only. These are the data and actions of the staff `/declaraciones` screens for the coming Next.js screen.
- The rules already exist. Approve and reject reuse `approve_declaration` / `reject_declaration`. The notarized mark and undo, the flag explanations and the list summary move out of `routes.py` into `service.py`, so the Jinja pages and the API share one copy.
- The list filters by today's stage tabs (`stage`, `reason`, `q`) and returns counts per stage for the tab badges. A refused transition answers 409 with the service's Spanish message.
- The work also covers the contract (`openapi.json`, the frontend client), `docs/WEB.md` and API tests that port the approve, reject, reassign, notarized and undo cases of `tests/web/test_declarations.py`.
- There is no UI in this job: the Next.js screen and the public form API are later tasks.

## Context
- **Existing API blueprint.** `app/declarations/api.py` defines `bp = APIBlueprint("declarations_api", url_prefix="/api/declarations")`. It already serves the four file downloads: `/files/{kind}`, `/cards/{card_id}/photos/{side}`, `/pdf` and `/photos.zip`. Those take `declarations.review` or `production.view`, and `service.may_download` decides what each one may open. The blueprint has an `after_request` that sets `Cache-Control: no-store`. It is registered in `app/web/app.py` (`csrf.exempt`, `register_api`). Its path models live in `app/declarations/schemas.py` (`DeclarationPath`, ...).
- **Jinja staff screens** live in `app/declarations/routes.py`, and every route there is `@permission_required("declarations.review")`:
  - **List** (`declarations()`). It reads `?stage=` (one of the `STAGE_FILTERS` values, defaulting to `to_review`), `?reason=` (`REASON_FILTERS` via `_reason_filter`, which also accepts `perdida`/`deterioro`) and `?q=`. It calls `declarations_repository.list_declarations(stage, query, reason)`, `list_cards_for_declarations` and `production_repository.production_statuses_for_orders`. It builds rows with `_declarant`, `_summarize` (card count, plate total, plates, reasons text, `has_loss`, `flagged_numbers`) and `declaration_stage`.
  - **Detail** (`_render_detail`). It loads the gestor customer, the cards, the stage, the attended order (`orders_repository.order_detail`, `production_repository.get_production_status`), the notarization state (`needs_notary`, `notarized_received_at`, the `notarized_received_by` username via `app.auth.repository.get_user_by_id`) and, per card: `plates_lost`, `flag_details` (only while pending, from `_flag_details`), the linked customer and ownership card, and `can_reassign` (pending and `card_other_owner` in the card's flags). `_flag_details` and `_card_line` / `_name_key` / `_fmt_date` read other domains through their repositories (orders, customers).
  - **Approve and reject** (`_decide`). They call `service.approve_declaration(conn, id, user_id, reassign_card_ids=..., note=...)` / `service.reject_declaration(conn, id, user_id, note)`, which raise `ValueError` with a Spanish message. Both check everything before the first write. The reassign ids are `declaration_cards.id` values taken from the `reassign_<id>` checkboxes. A success logs `"declaration review: user=%s declaration_id=%s decision=%s"`.
  - **Notarized** (`_set_notarized`). It requires `status == approved` and `requires_notarization(cards)`. The undo is refused once `production_order_id` is set. Marking twice keeps the first stamp. It writes through `declarations_repository.set_declaration_notarized_received` and logs `"declaration notarized: ..."`.
- **Rules and SQL.** `app/declarations/service.py` holds the review rules, `MIN_MONTHS_BETWEEN_PLATES`, `FILE_KINDS`, `CARD_PHOTO_SIDES` and `REVIEW_PERMISSION`. It already imports `customers_repository` and `orders_repository`. `app/declarations/repository.py` holds the records (`DeclarationRecord`, `DeclarationCardRecord`), `STAGES`, `declaration_stage`, `requires_notarization`, `_STAGE_SQL` and `list_declarations`.
- **Pattern to copy.** The API pattern is in `docs/WEB.md`, "API" → "Domain API pattern": query and path models with plain optional fields, and bodies declared for the contract via `bp.components_schemas` plus `openapi_extensions={"requestBody": ...}` and validated by hand with `ConfigDict(strict=True, extra="forbid")`. Reference implementations are `app/customers/api.py` (`PATCH`, `invalid_body`, 409) and `app/production/api.py` (`invalid_filter` on the list, `model_dump(mode="json")` for dates). Shared error helpers are in `app/shared/api.py` (`error_response`, `http_error_response`, `field_error_response`, `ErrorResponse`, `FieldErrorResponse`), and the shared `X-Requested-With` check answers 403 `missing_requested_with`. Use `signed_in_user()` from `app/shared/auth.py` for the reviewer.
- **Tests.**
  - `tests/api/test_declarations_api.py` covers the downloads and reuses fixtures from `tests/web/test_declarations.py` (`_unflagged_pending`, `_with_photos`, `_attend`, `_store`).
  - `tests/web/test_declarations.py` has `TestApprove`, `TestReject` and `TestNotarizedActions`, which are the cases to port.
  - `tests/api/test_openapi.py` lists `EXPECTED_OPERATIONS`.
  - `tests/core/test_declarations.py` and `tests/core/db/test_declarations.py` test the service and repository.
- **Contract.** `python -m app.openapi_export` writes `openapi.json`, and `cd frontend && npm run gen:api` writes `frontend/src/lib/api/schema.d.ts`.

## Requirements
1. **Shared logic in `service.py`.** Move these out of `app/declarations/routes.py` into `app/declarations/service.py` as public functions, and make `routes.py` call them so the Jinja pages render exactly as today:
   - The flag explanations: `_flag_details` and its helpers, returning `[{"flag", "title", "lines"}]`.
   - A structured card summary for the list: card count, plate total, plate numbers in card order, the reason counts with PÉRDIDA first, `has_loss`, and the 1-based numbers of the flagged cards. The Jinja page keeps its own display strings ("ABC123 · DEF45G +3", "2 pérdida · 1 deterioro"), built from this summary in `routes.py` or kept as a thin formatter there.
   - The notarized mark and undo rules from `_set_notarized`, as one service function (for example `set_notarized(conn, declaration_id, user_id, *, received)`). It raises `ValueError` with today's two Spanish messages and keeps the first stamp when marking twice.
   - The reason filter parsing (`_reason_filter` / `REASON_FILTERS`) where the API needs it.

   A domain still reaches other domains only through the modules `routes.py` already uses. Add no new cross-domain table queries in the declarations package.
2. **Stage counts in one query.** Add a repository function in `app/declarations/repository.py` that returns the number of declarations per stage (every `STAGES` value, 0 when none) in one SQL query built from `_STAGE_SQL`.
3. **`GET /api/declarations`.** `@permission_required("declarations.review")` only; `production.view` alone gets 403.
   - **Query model** (plain optional strings): `stage`, `reason` and `q`.
     - `stage` takes `to_review`, `awaiting_notarization`, `ready`, `attended`, `rejected` or `all`. It defaults to `to_review`.
     - `reason` takes `all`, `loss` or `deterioration`, plus today's `perdida`/`deterioro` aliases. It defaults to `all`.
     - An unknown `stage` or `reason` answers **400** `invalid_filter` with a Spanish message.
   - **200 body**: `{"items": [...], "counts": {"to_review", "awaiting_notarization", "ready", "attended", "rejected", "all"}}`. The `counts` come from Requirement 2 and ignore `q` and `reason`, like today's "Por revisar" counter. Items come in `list_declarations` order.
   - **Each item**:
     - `id`, `stage`, `status`, `acting_as` and `created_at` (ISO 8601).
     - `declarant`: `name`, `document_type`, `document_number`, from `submitted_data["declarant"]`.
     - `review_flags`.
     - `cards`: the structured summary from Requirement 1.
     - `attended_order`: `{"id", "order_number", "production_status"}`, or `null`. The order numbers and statuses for the whole page come from one batch lookup, never one query per row. Extend `production_statuses_for_orders` or add a sibling function in `app/production/repository.py`.
4. **`GET /api/declarations/{declaration_id}`.** `declarations.review` only. Unknown id: **404** `not_found`. The 200 body carries everything `declaration_detail.html` shows:
   - **The declaration**: `id`, `status`, `stage`, `acting_as`, `created_at`, `review_flags`, `accepted_data_policy_at` and `accepts_marketing`.
   - **People**: the full declarant (the `PersonInput` fields from `submitted_data`) and `gestor` (`{"id", "name"}` of the linked customer, or `null`).
   - **Review**: `review_note`, `reviewed_at` and `reviewed_by` (the username, or `null`).
   - **Cards**, each with:
     - `id`, `number` (position + 1), `reason`, `plate_quantity`, `plate_number`, `transit_license`, `engine_number`, `chassis_number`, `vehicle_type`, `registered_in`, `vehicle_brand`, `owner_relation`, `owner` (the `owner_data` person fields) and `review_flags`;
     - `flag_details` (from Requirement 1, only while the declaration is `pending_review`, else `[]`), `plates_lost` and `can_reassign`;
     - `customer` (`{"id", "name"}` or `null`) and `ownership_card` (`{"id", "plate_number", "transit_license"}` or `null`);
     - `photos`: `{"front", "back", "used_plates"}`, each the URL of the existing `/api/declarations/{id}/cards/{card_id}/photos/{side}` endpoint when the path is stored, else `null`.
   - **Files**: `{"signature", "notarized_pdf", "id_front", "id_back"}`, each the URL of `/api/declarations/{id}/files/{kind}` when the path is stored, else `null`. `pdf_url` is `/api/declarations/{id}/pdf` only when the declaration is approved, else `null`. `photos_zip_url` is `/api/declarations/{id}/photos.zip` only when at least one cédula or card photo is stored, else `null`.
   - **Plate total.** `plate_total` is the sum of the cards' `plate_quantity`.
   - **Notarization**: `{"needed", "received", "received_at", "received_by"}`, where `needed` is approved and has a PÉRDIDA card, and `received_by` is a username or `null`.
   - **Attended order**: `attended_order` (`{"id", "order_number", "production_status"}`, or `null`).
5. **`PATCH /api/declarations/{declaration_id}`.** `declarations.review` only. It needs `X-Requested-With` (the shared check).
   - **Body shapes.** The body is declared for the contract and validated by hand. It is exactly one of:
     - `{"status": "approved", "note"?: str|null, "reassign_card_ids"?: [int]}`. This calls `approve_declaration` with the reassign ids and the stripped note (blank → `None`).
     - `{"status": "rejected", "note": str}`. This calls `reject_declaration`. A missing or blank note answers **400** `invalid_fields` with `fields.note` = "Escribe una nota explicando el rechazo.".
     - `{"notarized": true|false}`. This calls the service function from Requirement 1.
   - **400** `invalid_body` for:
     - a body that is not a JSON object;
     - a wrong type;
     - an unknown key;
     - both `status` and `notarized`, or neither;
     - a `status` other than `approved`/`rejected`;
     - `reassign_card_ids` or `note` sent with `notarized`;
     - `reassign_card_ids` sent with `rejected`.
   - **Other answers.** An unknown id is **404** `not_found` (checked before calling the service). A `ValueError` from the service is **409** with the service's message unchanged:
     - code `review_conflict` for approve and reject (not pending, a card owned by someone else without reassignment, type conflicts, a reassign id from another declaration, ...);
     - code `notarization_conflict` for notarized (not eligible, or the undo after an order attended it).

     A refused change writes nothing.
   - **Success.** Commit, log exactly as the Jinja routes log (same logger messages, `decision=approve|reject` / `received=True|False`), and answer **200** with the updated detail from Requirement 4. The reviewer and the notarization user come from `signed_in_user()`.
6. **Models.** Every request, response, query and path model lives in `app/declarations/schemas.py`. Every route declares its success model and each error status in `responses={...}`. Keep the existing download endpoints and their permissions unchanged.
7. **Contract.** Regenerate `openapi.json` (`python -m app.openapi_export`) and `frontend/src/lib/api/schema.d.ts` (`cd frontend && npm run gen:api`). Add the three operations to `EXPECTED_OPERATIONS` in `tests/api/test_openapi.py`.
8. **API tests** in `tests/api/test_declarations_api.py`, reusing the `tests/web/test_declarations.py` fixtures. They cover:
   - **List**: the default stage, each stage, `reason`, `q`, `counts` and the item shape, including `attended_order`.
   - **Detail**: the shape, `flag_details` only while pending, file URLs only for stored files, and `pdf_url` only when approved.
   - **Approve**: success creates and links the customer and card. Approval with `reassign_card_ids` moves a card owned by someone else. The same approval without the ids is a 409 that changes nothing.
   - **Reject**: success, and a blank note answers 400 `invalid_fields`.
   - **Already reviewed**: approving or rejecting an approved or rejected declaration is a 409.
   - **Notarized**: mark, the second mark keeping the first stamp, undo, undo after attended (409), and not eligible (409).
   - **Errors and headers**: each `invalid_body` case, 404, 401 without a token, 403 for the `production` role on all three endpoints, 403 `missing_requested_with` on PATCH, and `Cache-Control: no-store`.
9. **Service and repository tests.** Add unit or db tests for the moved service functions where they need no HTTP: the notarized rules and the card summary in `tests/core/test_declarations.py`, and the stage counts in `tests/core/db/test_declarations.py`. The existing `tests/web/test_declarations.py` must keep passing unchanged.
10. **Docs.**
    - `docs/WEB.md`, "API": add a "Declaration review endpoints" table (method, path, body, answers, in the customers table's style) next to "Declaration file endpoints", stating the `declarations.review` permission and the 400/401/403/404/409 codes.
    - Update the `app/declarations/api.py` module docstring and the `app/web/app.py` comment that describes the blueprint.
    - Update the `app/declarations/` line in `CLAUDE.md` to mention the review API (list, detail, PATCH) beside the file download API.

## Acceptance criteria
1. As a `declarations.review` user, `GET /api/declarations` answers 200 with `items` in the `to_review` stage and a `counts` object holding the six keys. `?stage=all` returns every declaration, `?stage=bogus` answers 400 `invalid_filter` and `?reason=loss` keeps only the declarations with a PÉRDIDA card. Verify: the new list tests in `tests/api/test_declarations_api.py` pass.
2. `GET /api/declarations/{id}` answers 200 with the detail. For a pending flagged declaration, each flagged card has non-empty `flag_details` with a title and lines. After approval, `flag_details` is `[]`. File and photo URLs are `null` for unstored files, and `pdf_url` is `null` unless approved. An unknown id answers 404 `not_found`. Verify: the detail tests pass.
3. `PATCH {"status": "approved"}` on a clean pending declaration answers 200 with `status: "approved"`, and the cards' `customer` and `ownership_card` are set. On a declaration whose card belongs to another customer, it answers 409 `review_conflict` and nothing changes. Adding `"reassign_card_ids": [<card id>]` answers 200 and the ownership card's customer becomes the declared owner. Verify: the approve tests pass.
4. `PATCH {"status": "rejected", "note": "x"}` answers 200 with `status: "rejected"` and `review_note: "x"`. A blank note answers 400 `invalid_fields` with `fields.note`. Reviewing an already reviewed declaration answers 409. Verify: the reject tests pass.
5. `PATCH {"notarized": true}` on an approved declaration with a PÉRDIDA card answers 200 with `notarization.received: true`, and a second call keeps the first `received_at`. `{"notarized": false}` reverts it. The undo on an attended declaration and the mark on an ineligible one answer 409 `notarization_conflict`. Verify: the notarized tests pass.
6. A PATCH body with both `status` and `notarized`, with neither, with an unknown key, or with `status: "pending_review"` answers 400 `invalid_body`. A PATCH without `X-Requested-With` answers 403 `missing_requested_with`. Verify: the validation tests pass.
7. All three endpoints answer 401 without a token and 403 for the `production` user, and every answer carries `Cache-Control: no-store`. Verify: the auth tests pass.
8. The Jinja `/declaraciones` list, detail, approve, reject and notarized pages behave as before. Verify: `tests/web/test_declarations.py` passes with no edits to that file.
9. `openapi.json` contains `/api/declarations` (get) and `/api/declarations/{declaration_id}` (get, patch), and `tests/api/test_openapi.py` lists them. Verify: `python -m app.openapi_export --check` exits 0, and `cd frontend && npm run gen:api:check` passes.
10. `grep -n "_flag_details\|_set_notarized" app/declarations/routes.py` finds no rule bodies: the flag explanations and the notarized rules live in `app/declarations/service.py` and `routes.py` only calls them.
11. `docs/WEB.md` has a declaration review endpoints table that lists the three operations with their bodies and status codes, and `CLAUDE.md` mentions the review API under `app/declarations/`.

## Out of scope
- The Next.js declarations screen, the triage layout and the `A`/`R` shortcuts (later task; no frontend code beyond the regenerated `schema.d.ts`).
- The public form API (`/api/public/...`) and any change to `public_routes.py`.
- Removing, redirecting or restyling the Jinja `/declaraciones` pages or their templates.
- Changing the review rules themselves, or rewording the service's existing Spanish messages (including their usted forms). They are returned as they are.
- Changing the permissions or behaviour of the existing download endpoints, or of `service.may_download`.
- Opening the new endpoints to `production.view`.
- Pagination, sorting options, or exposing `submitter_ip` / `user_agent`.
- Any schema migration.

## Assumptions
- **Unknown filters.** An unknown `stage` or `reason` answers 400 `invalid_filter` instead of falling back to the default like the Jinja page does. Reason: it matches the production and customers APIs' `invalid_filter`.
- **Counts ignore filters.** `counts` ignore `q` and `reason`. Reason: they are tab badges for the whole queue, like today's "Por revisar" counter.
- **All plate numbers.** List items return every plate number, structured, instead of the "first 2 + N" string. Reason: `MAX_CARDS` is 30 and the screen should choose its own truncation.
- **Field name `note`.** The PATCH uses `note` (not the issue's `reason`). Reason: it is the service's and the form's name, and intake fixed it.
- **409 codes.** A 409 uses the two codes `review_conflict` and `notarization_conflict`, carrying the service's message. Reason: the service raises a plain `ValueError`, and adding one exception class per rule is beyond the smallest change.
- **Blank rejection note.** A blank rejection note answers 400 `invalid_fields` with a tú message. Reason: the intake asks for a 400, and the API copy rule is tú. The Jinja page keeps the service's message.
- **URLs only.** Detail URLs are relative `/api/declarations/...` paths, included when the path is stored. The API does not check whether the file is still on disk. Reason: the download endpoints already answer 404 for a missing file.
- **No-op notarized change.** `{"notarized": false}` on a declaration that was never marked, and still eligible, answers 200 and changes nothing. Reason: this mirrors `_set_notarized`, which only writes on a real change.
