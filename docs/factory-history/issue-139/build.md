STATUS: READY

# Build: Declaration file download API

## Summary
- Adds four read-only `GET` endpoints under `/api/declarations/{declaration_id}/` (`files/{kind}`, `cards/{card_id}/photos/{side}`, `pdf`, `photos.zip`) that answer like the Jinja downloads.
- Access: `declarations.review` opens everything. `production.view` alone opens only the cédula and card photos of a linked declaration; everything else gets `404 not_found`.
- The file kinds, card sides, ZIP build, signature read, PDF build and access rule (`may_download`) now live in `app/declarations/service.py`. The Jinja declaration and production routes share them.
- Contract, typed client, tests and docs are updated. Draft PR #243.

## Changes
- `app/declarations/service.py`: adds the "file downloads" section: `FILE_KINDS`, `CARD_PHOTO_SIDES`, `ID_PHOTO_KINDS`, the `DOWNLOAD_*` names, `may_download`, `_photo_entries`, `build_photos_zip` (bytes or None), `_read_signature` and `build_pdf`. `build_pdf` takes `pdf.build_declaration_pdf` as an argument because `pdf.py` imports this module's legal text (a module-level import would be circular). That also keeps the existing monkeypatch of `app.declarations.routes.build_declaration_pdf` in the tests working.
- `app/declarations/routes.py`: uses the service constants and builders; drops its own copies and the imports nothing uses anymore. URLs, status codes, headers and file names are unchanged.
- `app/production/routes.py`: imports `CARD_PHOTO_SIDES`, `FILE_KINDS` and `ID_PHOTO_KINDS` from `app.declarations.service` instead of `app.declarations.routes`.
- `app/declarations/schemas.py` (new): path models `DeclarationPath`, `DeclarationFilePath` and `DeclarationCardPhotoPath`, with plain types.
- `app/declarations/api.py` (new): the `declarations_api` `APIBlueprint` (`/api/declarations`, tag `declarations`, `after_request` sets `no-store`). It has four routes, each `@permission_required("declarations.review", "production.view")` followed by `may_download`. The 200 is documented as a binary file response with its content types; 401, 403 and 404 use `ErrorResponse`.
- `app/web/app.py`: imports the blueprint, `csrf.exempt`, `register_api`, and adds a line to the docstring.
- `openapi.json` and `frontend/src/lib/api/schema.d.ts`: regenerated.
- `tests/api/test_openapi.py`: adds the four operations to `EXPECTED_OPERATIONS`.
- `tests/api/test_declarations_api.py` (new): the API integration tests.
- `tests/core/test_declaration_downloads.py` (new): unit tests for the access rule.
- `docs/WEB.md`: adds the "Declaration file endpoints" paragraph and table. `docs/PRODUCTION.md`: adds the API rows and a pointer. `docs/ARCHITECTURE.md`: says where the constants live now and adds `api.py`. `CLAUDE.md`: the `app/declarations/` bullet names `api.py` and `schemas.py`.

## Acceptance criteria
1. [x] Admin `files/signature`: 200, `image/png`, the stored bytes, `no-store`, `nosniff`. Evidence: `TestFiles::test_reviewers_get_every_file[signature-...-admin]` passes.
2. [x] The production user gets 200 on `files/id_front`, `files/id_back` and `cards/<id>/photos/front|back|used_plates` of a linked declaration, and `404 not_found` on all of them for an unlinked one. Evidence: `test_production_gets_the_cedula_photos_of_a_linked_declaration`, `TestCardPhotos::test_each_side_of_a_linked_declaration[...production]` and `TestAccess::test_production_gets_404_for_everything_of_an_unlinked_declaration` pass.
3. [x] The production user gets `404 not_found` on `files/signature`, `files/notarized_pdf`, `pdf` and `photos.zip` of a linked, approved declaration with every file stored. Evidence: `test_production_gets_404_for_the_private_files_of_a_linked_declaration` passes.
4. [x] Without a token every endpoint answers `401 not_authenticated`; a role with neither permission gets `403 forbidden`. Evidence: `test_no_token_is_401` and `test_neither_permission_is_403` pass, covering all endpoints.
5. [x] Unknown declaration, `files/foo`, `photos/foo`, a card of another declaration, and a file gone from disk each answer `404 not_found` JSON. Evidence: `test_unknown_kind_or_declaration_or_missing_file_is_404`, `test_unknown_side_or_a_card_of_another_declaration_is_404`, `test_a_missing_photo_file_is_404` and `test_no_stored_file_is_404` pass.
6. [x] The PDF of an approved declaration answers 200 `application/pdf`, `attachment; filename=declaracion-<id>.pdf`; a pending one answers `404 pdf_not_available` with the Spanish message. Evidence: `TestPdf` passes, including a run with the real generator.
7. [x] The ZIP answers `attachment; filename=declaracion-<id>-fotos.zip`, `application/zip`, with the same names and bytes as `/declaraciones/<id>/photos.zip`. Evidence: `test_zip_equals_the_jinja_zip` passes; it also removes one file first, so the skip behaviour is compared too.
8. [x] `openapi.json` has the four paths with only `get`. Evidence: `python -m app.openapi_export --check` exits 0, `npm run gen:api:check` passes ("schema.d.ts matches openapi.json"), and `test_openapi.py` passes.
9. [x] `grep -n "app.declarations.routes" app/production/routes.py` prints nothing. `grep -rn "FILE_KINDS = \|CARD_PHOTO_SIDES = \|def _photo_entries" app` lists only `app/declarations/service.py` (lines 759, 766, 791).
10. [x] `tests/web/test_declarations.py` and `tests/web/test_production.py` pass unchanged (part of the 440-test quick run).
11. [x] `tests/core/test_declaration_downloads.py` covers both permissions, linked and unlinked, and each download; it is selected by `-k declaration` and passes.
12. [x] `grep -n "/api/declarations" docs/WEB.md docs/PRODUCTION.md` shows WEB.md lines 537-540 and PRODUCTION.md lines 100-101. `CLAUDE.md` line 126 and the lines after it name `api.py`.

## Validation
- `factory/bin/gate 046 --quick` on tests/api/test_declarations_api.py, tests/core/test_declaration_downloads.py, tests/api/test_openapi.py, tests/web/test_declarations.py, tests/web/test_production.py, tests/core/test_declarations.py and tests/core/test_declaration_pdf.py: ruff and mypy pass, 440 passed.
- After removing one redundant test, the same command on the three new and changed test files: 100 passed.
- `ruff check` on the new and changed test files: passed.
- `python -m app.openapi_export --check`: exit 0.
- `cd frontend && npm run gen:api:check && npm run typecheck`: passed.

## Log
### Round 1
- The previous session had not committed anything yet, so I built the whole spec in this session.
- Moved the download helpers into the service, added the API, schemas, contract, tests and docs, and opened draft PR #243.
- Decision: `service.build_pdf` takes the PDF builder as an argument. Importing `pdf.py` from the service would be circular, and it keeps the existing tests unchanged (they monkeypatch `routes.build_declaration_pdf`).
