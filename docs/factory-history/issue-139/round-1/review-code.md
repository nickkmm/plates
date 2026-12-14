VERDICT: PASS

## Summary
- Adds four read-only GET endpoints under /api/declarations/{id}/ in a new api.py, with path models in schemas.py, registered with csrf.exempt and register_api.
- Download constants, ZIP build, signature read, PDF build and the pure may_download access rule moved into service.py. The Jinja declaration and production routes now use them, and production no longer imports from app.declarations.routes.
- Access matches the spec: declarations.review opens everything. production.view alone opens only the cédula and card photos of a linked declaration. Everything else is the same 404 not_found. A non-approved PDF gives 404 pdf_not_available.
- Contract, typed client, EXPECTED_OPERATIONS, API and unit tests, and docs are updated. The full checks passed (2307 passed).

## Findings
None.

## Notes
- service.build_pdf takes the PDF builder as an argument to avoid a circular import with pdf.py. This is a bit unusual, but it is documented and keeps the existing monkeypatch tests working.
- The CLAUDE.md bullet for app/declarations/ has one line over the usual wrapping width. This is cosmetic.
