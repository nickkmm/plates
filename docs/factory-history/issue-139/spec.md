# Declaration file download API

> Issue #139: Add the declaration download endpoints shared by production and declarations

## Summary
- Add four read-only `GET` endpoints under `/api/declarations/{declaration_id}/...` (stored files, card photos, generated PDF, photos ZIP) in a new `app/declarations/api.py`, answering exactly like today's Jinja downloads.
- Access follows intake's narrowed scope: `declarations.review` opens everything; `production.view` alone opens only the cédula photos and card photos of a declaration linked to an order, and gets `404` for everything else.
- The shared tables and builders (file kinds, card sides, ZIP entries, PDF build) move into `app/declarations/service.py`, so the Jinja routes, the production routes and the API use one copy.
- High risk: these endpoints serve ID photos and signatures, so the access checks and their tests are the core of the change.
- Contract (`openapi.json`), frontend client, `tests/api` tests and docs are updated; the Jinja routes stay.

## Context
- **Today's Jinja downloads** (`app/declarations/routes.py`, all `@permission_required("declarations.review")`):
  - `GET /declaraciones/<id>/file/<kind>` (`declaration_file`): `FILE_KINDS` maps `signature` -> (`declarant_signature_path`, `image/png`), `notarized_pdf` -> (`notarized_pdf_path`, `application/pdf`), `id_front` / `id_back` -> (`declarant_id_front_path` / `declarant_id_back_path`, `None` = photo typed by extension). Unknown kind or declaration: 404.
  - `GET /declaraciones/<id>/cards/<card_id>/photo/<side>` (`declaration_card_photo`): `CARD_PHOTO_SIDES` maps `front`, `back`, `used_plates` to `card_front_path`, `card_back_path`, `used_plates_photo_path`; the card must be one of `declarations_repository.list_declaration_cards(conn, declaration_id)`.
  - `GET /declaraciones/<id>/photos.zip` (`declaration_photos_zip`, entry names from `_photo_entries`): `cedula-frente`, `cedula-atras`, then `tarjeta-<position+1>-<clean_plate or sin-placa>-frente|atras|placas-usadas`, each plus the stored file's suffix; `ZIP_STORED`; files missing on disk are skipped; 404 when none remain; `attachment` `declaracion-<id>-fotos.zip`, `application/zip`, `nosniff`, `no-store`.
  - `GET /declaraciones/<id>/pdf` (`declaration_pdf`, with `_read_signature`): only for `STATUS_APPROVED` declarations (otherwise 404), `build_declaration_pdf(declaration=..., cards=..., signature_png=..., issued_at=utc_now())` from `app/declarations/pdf.py`; `attachment` `declaracion-<id>.pdf`, `application/pdf`, `nosniff`, `no-store`.
- **Production's linked downloads** (`app/production/routes.py`, `@permission_required("production.view")`): `_linked_declaration` returns 404 unless `declaration.production_order_id == order_id`; `declaration_file` serves only `ID_PHOTO_KINDS = ("id_front", "id_back")`; `declaration_card_photo` serves all three card sides. It imports `FILE_KINDS` and `CARD_PHOTO_SIDES` from `app.declarations.routes` (a routes-to-routes import across domains).
- **File serving**: `app/shared/uploads.py`: `send_stored_file(stored_name, mimetype)` (inline, `nosniff`, `no-store`, `abort(404)` on no name / bad name / missing file / unknown photo extension) and `resolve_upload_path`.
- **Auth**: `app/shared/auth.py`: `permission_required(*codes)` (401 JSON under `/api` without a token, 403 when none of the codes is held) and `has_permission(code)`; both read only the access token.
- **API plumbing**: `app/shared/api.py` (`ErrorResponse`, `error_response`, `http_error_response`; any `abort(404)` under `/api` becomes the JSON `not_found` error). The domain API pattern to copy is `app/production/api.py` (`APIBlueprint`, `@bp.after_request` `_no_store`, path models in `schemas.py`, `responses={...}`), registered in `app/web/app.py` with `csrf.exempt(...)` and `app.register_api(...)`. Documented in `docs/WEB.md`, "API" / "Domain API pattern".
- **Service**: `app/declarations/service.py` (pure business logic, "No Flask") has no download helpers today; `app/declarations/` has no `api.py` or `schemas.py` yet.
- **Permissions seeded** (`init.sql`): `admin` and `point_of_sale` hold both `declarations.review` and `production.view`; `production` holds only `production.view`.
- **Tests to reuse**: `tests/api/_helpers.py` (`api_login`), `tests/conftest.py` users (`TEST_USERNAME` admin, `PRODUCCION_USERNAME` production, `PUNTO_VENTA_USERNAME` point_of_sale), `_custom_role_user` in `tests/api/test_production_api.py` (a user whose role lacks the permission), and the upload fixtures in `tests/web/test_declarations.py` (`uploads`, `_store`, `_with_files`, `_with_photos`, `_approved`). `tests/api/test_openapi.py` holds `EXPECTED_OPERATIONS` and checks every documented 4xx references `ErrorResponse`.
- **Docs**: `docs/WEB.md` (routes table rows for the Jinja downloads; the "API" section with one endpoints table per domain), `docs/PRODUCTION.md` (routes table, lines ~92-98), `docs/MIGRATION_PLAN.md` line ~104 (already lists these endpoints), `CLAUDE.md` (the `app/declarations/` bullet lists the package's files).

## Requirements
1. **Shared logic in `app/declarations/service.py`** (still no Flask imports):
   - Move `FILE_KINDS` and `CARD_PHOTO_SIDES` there, and add the production-visible kinds (the `("id_front", "id_back")` set now named `ID_PHOTO_KINDS` in `app/production/routes.py`) as one constant there.
   - Move the ZIP entry logic (`_photo_entries`) and the ZIP build there as a function that returns the ZIP bytes, or `None` when no photo file remains on disk (same entries, entry names with suffix, order, `ZIP_STORED`, skip-missing behaviour as today).
   - Move the signature read (`_read_signature`) and the PDF build there as a function returning the PDF bytes for a declaration and its cards.
   - Add one pure function deciding whether a request may open a given download, from: whether the user holds `declarations.review`, whether they hold `production.view`, whether the declaration has `production_order_id` set, and which download it is (a file kind, a card photo, the PDF, the ZIP). Rule: `declarations.review` -> any; otherwise `production.view` -> only `id_front`, `id_back` and card photos, and only when linked; otherwise no.
2. `app/declarations/routes.py` and `app/production/routes.py` use those service names instead of their own copies; `app/production/routes.py` no longer imports from `app.declarations.routes`. Both Jinja route sets keep their URLs, permissions, status codes, headers and file names unchanged, and the existing tests in `tests/web/` keep passing.
3. **New `app/declarations/schemas.py`** with the path models (`declaration_id: int`, `card_id: int`, `kind: str`, `side: str`; plain types, so flask-openapi3's 422 never fires).
4. **New `app/declarations/api.py`**: an `APIBlueprint` named `declarations_api`, `url_prefix="/api/declarations"`, tag `declarations`, with an `after_request` that sets `Cache-Control: no-store` on every answer, registered in `app/web/app.py` with `csrf.exempt` and `app.register_api` next to the others. Four routes, each `@permission_required("declarations.review", "production.view")`, then the service access rule:
   - `GET /api/declarations/{declaration_id}/files/{kind}`: the stored file through `send_stored_file`, with the `FILE_KINDS` mimetype (inline, `nosniff`, `no-store`).
   - `GET /api/declarations/{declaration_id}/cards/{card_id}/photos/{side}`: the card photo through `send_stored_file(..., None)`; the card must belong to that declaration.
   - `GET /api/declarations/{declaration_id}/pdf`: the generated PDF, `attachment` `declaracion-{id}.pdf`, `application/pdf`, `nosniff`, `no-store`; only for an approved declaration.
   - `GET /api/declarations/{declaration_id}/photos.zip`: the ZIP from the service, `attachment` `declaracion-{id}-fotos.zip`, `application/zip`, `nosniff`, `no-store`.
5. **Status codes** (all errors in the `{"error": {"code", "message"}}` shape with Spanish messages, `no-store`):
   - No valid token: `401` `not_authenticated`. A token with neither `declarations.review` nor `production.view`: `403` `forbidden`.
   - Unknown declaration, unknown kind or side, card not in that declaration, no stored file or file missing on disk, ZIP with no photo left: `404` `not_found`.
   - A `production.view`-only user asking for an unlinked declaration, or for `signature`, `notarized_pdf`, `pdf` or `photos.zip` of any declaration: `404` `not_found` (identical to an unknown declaration).
   - `pdf` of an existing declaration that is not approved, for a `declarations.review` user: `404` with code `pdf_not_available` and the message "El PDF solo está disponible para declaraciones aprobadas.".
6. **Contract**: each route declares its responses (`200` as a binary file response with its content type(s), and `401`, `403`, `404` with `ErrorResponse`). Regenerate `openapi.json` (`python -m app.openapi_export`) and `frontend/src/lib/api/schema.d.ts` (`cd frontend && npm run gen:api`), and add the four operations to `EXPECTED_OPERATIONS` in `tests/api/test_openapi.py`.
7. **Tests**:
   - `tests/api/test_declarations_api.py` (database tests, reusing the fixtures named in Context): for each endpoint, `200` for an admin / `point_of_sale` user with the right body, content type and `Content-Disposition`; `200` for the `production` user on `files/id_front`, `files/id_back` and each card photo side of a linked declaration; `404` for the `production` user on an unlinked declaration and on `files/signature`, `files/notarized_pdf`, `pdf` and `photos.zip` of a linked one; `401` anonymous; `403` for a custom-role user with neither permission; `404` for unknown declaration, kind, side, a card of another declaration and a missing file; `404` `pdf_not_available` for a pending declaration; `Cache-Control: no-store` on successes and errors.
   - A test that `GET /api/declarations/{id}/photos.zip` and `GET /declaraciones/{id}/photos.zip` return ZIPs with the same `namelist()` and the same bytes per entry.
   - Unit tests in `tests/core/` for the service access rule (every combination of the two permissions, linked or not, and each download).
8. **Docs**:
   - `docs/WEB.md`, "API": a "Declaration file endpoints" paragraph and table (like the production one) with the four paths, the access rule, the answers and the headers; mention that the Jinja downloads share `service.py` with them.
   - `docs/PRODUCTION.md`: add the API rows (production staff open the cédula and card photos of a linked declaration through `/api/declarations/...`).
   - `CLAUDE.md`: add `api.py` (and `schemas.py`) to the `app/declarations/` bullet.

## Acceptance criteria
1. Signed in as admin, `GET /api/declarations/<id>/files/signature` on a declaration with a stored signature answers `200`, `image/png`, the stored bytes, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`. Verify: `pytest tests/api/test_declarations_api.py`.
2. Signed in as the `production` user, `files/id_front`, `files/id_back` and `cards/<card_id>/photos/front|back|used_plates` of a declaration with `production_order_id` set answer `200`; the same requests on a declaration without `production_order_id` answer `404` `not_found`. Verify: `pytest tests/api/test_declarations_api.py`.
3. Signed in as the `production` user, `files/signature`, `files/notarized_pdf`, `pdf` and `photos.zip` of a linked, approved declaration with all files stored answer `404` `not_found`. Verify: `pytest tests/api/test_declarations_api.py`.
4. Without a token every endpoint answers `401` `not_authenticated` JSON; a user whose role holds neither permission gets `403` `forbidden`. Verify: `pytest tests/api/test_declarations_api.py`.
5. Unknown declaration, kind (`files/foo`), side (`photos/foo`), a card id from another declaration, and a stored name whose file is gone each answer `404` `not_found` JSON. Verify: `pytest tests/api/test_declarations_api.py`.
6. `GET /api/declarations/<id>/pdf` for an approved declaration answers `200` `application/pdf` with `Content-Disposition` `attachment; filename=declaracion-<id>.pdf`; for a pending one, `404` `pdf_not_available`. Verify: `pytest tests/api/test_declarations_api.py`.
7. `GET /api/declarations/<id>/photos.zip` answers `attachment; filename=declaracion-<id>-fotos.zip`, `application/zip`, and its entries (names and bytes) equal those of `GET /declaraciones/<id>/photos.zip` for the same declaration. Verify: `pytest tests/api/test_declarations_api.py`.
8. `openapi.json` contains the four paths under `/api/declarations/`, each with only `get`, and `python -m app.openapi_export --check` exits 0; `cd frontend && npm run gen:api:check` passes. Verify: run both commands.
9. `app/production/routes.py` no longer imports from `app.declarations.routes` (`grep -n "app.declarations.routes" app/production/routes.py` prints nothing), and `FILE_KINDS`, `CARD_PHOTO_SIDES` and the ZIP entry logic are defined only in `app/declarations/service.py` (`grep -rn "FILE_KINDS = \|CARD_PHOTO_SIDES = \|def _photo_entries" app` lists only that file).
10. The existing Jinja download tests still pass unchanged: `pytest tests/web/test_declarations.py tests/web/test_production.py`.
11. The service access rule has unit tests in `tests/core/` covering both permissions, linked and unlinked, and each download. Verify: `pytest tests/core -k declaration`.
12. `docs/WEB.md` has the declaration file endpoints table, `docs/PRODUCTION.md` lists the API rows, and `CLAUDE.md`'s `app/declarations/` bullet names `api.py`. Verify: `grep -n "/api/declarations" docs/WEB.md docs/PRODUCTION.md` and `grep -n "app/declarations/" CLAUDE.md`.

## Out of scope
- Giving production staff the signature, the notarized PDF, the generated PDF or the photos ZIP (intake kept today's access; that is a separate decision for INGSE).
- The other declarations API endpoints (`GET /api/declarations`, `GET/PATCH /api/declarations/{id}`, the public form API).
- Switching any Next.js or Jinja screen to the new links, or removing or changing the Jinja download routes.
- Storage changes (phase 5), new upload formats, or changes to `app/shared/uploads.py` behaviour.
- Requiring an `order_id` in the API path, or checking which order the production user is looking at (`production.view` already sees every order).
- Any schema or migration change; any change to `factory/checks.sh` or `factory/config.json`.

## Assumptions
- A `production.view`-only user asking for a file outside their set, or for an unlinked declaration, gets `404`, not `403`: intake's rule, so production staff can't probe which declarations exist.
- A user holding both permissions is treated as `declarations.review` (full access): the stronger permission already allows everything.
- "Linked" means `production_order_id` is set, with no further check on the order: `production.view` sees every order on the board, matching the issue's wording.
- A non-approved PDF answers `404` with a specific `pdf_not_available` code and the existing Spanish message, rather than the generic `not_found`: today's route already carries that message, and the screen can show it.
- Path parameters `kind` and `side` are plain strings validated in the view (unknown -> `404`), not enums: the domain API pattern keeps path fields plain so flask-openapi3's 422 never fires, and today's routes answer 404.
- The new API needs no `X-Requested-With` header: all four are `GET`, so plain links work as the issue asks.
