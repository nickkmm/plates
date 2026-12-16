VERDICT: PASS

## Summary
- Adds the public `GET /api/public/declaration-form` and `POST /api/public/declarations` endpoints, which call one shared pipeline in `app/declarations/submission.py`.
- `public_routes.py` now keeps only availability, the body cap, CSRF and rendering. `public_api.py` keeps only availability, the body cap and the JSON mapping. No pipeline step is duplicated.
- `service.py` gains `DeclarationError` and `declaration_errors`, a single rule set. `validate_declaration` derives its strings from it, so messages and order are unchanged. Card errors are keyed by the index the browser posted.
- The 201 body is always `{"received": true}`, and the four headers are applied to every response. Both honeypot and accepted submissions return None from the pipeline, so they answer identically.
- The contract, typed client, docs and tests are updated. The full checks passed (2652 tests). The existing HTML test assertions are untouched; only the import, the stub and its monkeypatch target changed.

## Findings
None.

## Notes
- CLAUDE.md and `app/declarations/__init__.py` have a few over-long lines after the edit (the `app/declarations/` bullet). Rewrapping them is cosmetic.
- An error outside the save step (for example a full disk while a photo is being stored) can still leave files behind. This is the same as `/declaracion` today, and the builder documented it.
