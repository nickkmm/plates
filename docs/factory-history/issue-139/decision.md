ESCALATE

## Summary
- Adds four read-only GET endpoints under `/api/declarations/{id}/`: stored files, card photos, the generated PDF and the photos ZIP. They answer like today's Jinja downloads.
- Access: `declarations.review` opens everything. `production.view` alone opens only the cédula and card photos of a declaration linked to an order. Everything else answers the same `404 not_found`.
- The download helpers (kinds, sides, ZIP, PDF and the `may_download` rule) moved to `app/declarations/service.py`, so the Jinja and production routes now share them.
- Gate PASS (2307 tests). The code and security reviews both PASS with no findings.
- Escalated with "don't merge yet": this adds route permissions on personal data (ID photos, signatures), and intake made an access decision that goes against the issue's literal wording.

## Why
Every acceptance criterion is met, the final round passed, and the change stays inside intake's Scope. The project rules still ask a person to check any change that touches route permissions or the personal data from the declaration form, and this PR adds new permissioned routes that serve ID photos and signatures. Intake also narrowed the issue's "same behavior" to today's production access. Whether production staff should get those files is a business decision for INGSE.

## Acceptance criteria
1. Admin `files/signature` answers 200 `image/png` with `no-store` and `nosniff`: met. Covered by `TestFiles` in tests/api/test_declarations_api.py, and the gate passed.
2. Production gets 200 on the cédula and card photos of a linked declaration and 404 on an unlinked one: met. I checked `service.may_download` myself: it allows production only when `linked` and only for `ID_PHOTO_KINDS` or a card photo. The API runs it after the declaration lookup.
3. Production gets 404 on signature, notarized_pdf, pdf and photos.zip of a linked declaration: met. Same rule, tested by `test_production_gets_404_for_the_private_files_of_a_linked_declaration`.
4. 401 without a token, 403 with neither permission: met. Every route has `@permission_required("declarations.review", "production.view")`, and tests cover all endpoints.
5. Unknown declaration, kind or side, a card of another declaration, or a missing file answer 404: met. I checked the dict lookups and `next(... c.id == card_id)` in api.py, and tests cover each case.
6. PDF 200 with `attachment`, and `pdf_not_available` when the declaration is pending: met. `TestPdf` passes, and the PDF code is reached only after `may_download`, so production can't use it to probe declarations.
7. The ZIP equals the Jinja ZIP: met. Both routes use `service.build_photos_zip`, and `test_zip_equals_the_jinja_zip` passes.
8. The OpenAPI paths are GET only, and `openapi_export --check` and `gen:api:check` pass: met, per build.md, and test_openapi.py passes in the gate.
9. No `app.declarations.routes` import in production routes, and the constants are defined only in service.py: met. I ran both greps: the first prints nothing, the second lists only service.py lines 759, 766 and 791.
10. The existing Jinja tests in tests/web pass unchanged: met, as part of the full gate run.
11. Unit tests for the access rule: met (tests/core/test_declaration_downloads.py).
12. Docs updated in WEB.md, PRODUCTION.md and CLAUDE.md: met. ARCHITECTURE.md was updated too.

## For the human
Recommendation: don't merge yet

The code, tests and reviews are clean. Per the project's rules, a person has to check it first because it adds route permissions on the personal data from the declaration form. Please check:

1. **The access decision.** The issue asked for "the same behavior as today's routes" with `production.view` on a linked declaration. Intake kept today's narrower production access: only the cédula photos and card photos. The signature, the notarized PDF, the generated PDF and the photos ZIP stay `declarations.review` only. Confirm that this is what INGSE wants. If production should get more, that is a small follow-up.
2. **The access rule and how the routes use it.** Read `app/declarations/service.py` (`may_download`, the "file downloads" section) and `app/declarations/api.py`. Every disallowed request has to answer the same 404 as an unknown declaration.
3. **No CSRF or header check on these GETs.** The `/api/declarations` blueprint is CSRF-exempt and needs no `X-Requested-With`. That is acceptable for side-effect-free downloads, and the Jinja downloads have the same exposure today.
4. **The refactor of the existing routes.** `app/declarations/routes.py` and `app/production/routes.py` now use the service helpers. Behavior should be unchanged (tests/web passes), but a quick read is worthwhile.

Nothing here adds a migration, an environment variable, a dependency or a deploy config change.
