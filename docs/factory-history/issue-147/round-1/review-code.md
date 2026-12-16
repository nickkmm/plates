VERDICT: PASS

## Summary
- The edit and delete rules moved from the Jinja routes into service.update_order and service.delete_order, and both doors call them.
- PUT and DELETE /api/orders/{id} follow the create pattern: hand-validated body, invalid_body, invalid_fields, 404, 409 order_delivered, 204.
- The header normalization is shared by one helper (_header_values) with create_order, and the log line comes from one function.
- Plate-id ownership, repeated-id and blank-type refusals all run before the first write.
- Contract, generated client, docs and tests are updated; checks.sh passed (2634 tests).

## Findings
None.

## Notes
- The service checks run before any write and the routes commit, so a refused save leaves the data untouched, as the spec asks.
- The reposición mark loss on untouched rows is kept on purpose and listed as a PR follow-up.
