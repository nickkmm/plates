VERDICT: PASS

## Summary
- The app is now a flask-openapi3 `OpenAPI` app, and the four `/api/auth` JSON endpoints sit on an `APIBlueprint` named `auth_api`. Both `/continue` routes and the Jinja routes are left out of the contract with `doc_ui=False`.
- The login view still validates the body by hand, and the body is declared for the contract only, so runtime behaviour is unchanged. The library's 422 and its schema are removed in a small subclass.
- `app/openapi_export.py` provides `generate`, `write`, `check` and `main` with `--check`. It is byte-stable and sets placeholder secrets only with `setdefault`. The committed `openapi.json` and the `.gitattributes` LF rule are in place.
- Swagger UI is served only when `OPENAPI_DOCS` is exactly `1`. The new tests cover the paths, the `ErrorResponse` refs, the missing 422, a stale or missing file and the default 404. The docs, `.env.example` and `CLAUDE.md` are updated.

## Findings
None.

## Notes
- `test_docs_are_off_by_default` would fail if a developer has `OPENAPI_DOCS=1` exported in their shell. This is an acceptable edge case.
- `_PlatesOpenAPI.generate_spec_json` depends on library internals (`spec_json`, `validation_error_status`). The pinned versions and the contract test would catch a break.
