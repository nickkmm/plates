VERDICT: PASS

## Summary
- The whole /ingest save flow now lives in service.create_order. The checks run in the order the spec gives, all on the caller's connection, and nothing is committed inside the function.
- The Jinja POST /ingest is a thin caller that maps each typed exception back to the old template variables. POST /api/orders uses the same function and answers 201/400/409 with the documented codes.
- The declaration is linked by the id that process_rows or replace_order inserted (Summary.order_ids). The number lookup is gone, and both doors write the same log line through log_created_order.
- The voseo strings are reworded. openapi.json, the generated client and the docs, including CLAUDE.md, are updated. The service imports nothing from app.web.
- checks.md shows 2574 passed. The new tests cover the spec's list, including parity and the same-number link.

## Findings
None.

## Notes
- I read the diff, not every test. I did not re-run anything beyond the checks already recorded.
- The API's 201 is built from get_order_detail after create_order in the same transaction. That is fine, and the `assert detail is not None` is acceptable.
- The Jinja route still reads the form field `replace_order`. That is the template's own field name, so it is expected.
