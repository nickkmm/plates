VERDICT: PASS

## Summary
- Both endpoints are implemented as specced, with the shared logic in `app/orders/drafts.py` (no Flask or `app.web` imports). The Jinja routes now only convert drafts to form dicts.
- `read_uploaded_pedido` is the single upload reader: it logs a parser crash, answers 400 `invalid_file`, and drops NUL and lone surrogates.
- 413 is added to `HTTP_ERRORS`. The contract, generated schema, docs and tests were updated, and the checks passed.
- Exempt plates now come from one function (`declaration_plates`) shared by the draft and `create_order`.

## Findings
None.

## Notes
- The reworded rejected and attended declaration messages also change the `POST /api/orders` 409 text. The builder flagged this and it follows requirement 18. The code and shape are unchanged, so this is acceptable.
- `_storable` also strips whitespace from every parsed text. Parsers already do this, so it should be harmless.
