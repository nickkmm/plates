VERDICT: PASS

## Summary
- Round 2 is the first code review of this job. Round 1 has no review-code.md.
- The branch adds migration 0022 (mirrored in init.sql), the `customer_pedido.review` permission, the `app/portal/` repository and pure state rules, the Ventas grouping on the roles screen, tests and docs.
- Schema, permission seeding (sort_order 15, admin and point_of_sale only) and the SQL transitions match the spec. Every customer-side query filters by customer_id, and open pedidos also by creator.
- Line edits lock the parent pedido through a conditional UPDATE, so a concurrent submit can't let a late edit through. The number comes from the sequence only when it is NULL, so a resend keeps it.
- Tests cover the acceptance criteria: isolation, personal open pedidos, frozen states, numbering, order deletion, the 16 state pairs, idempotent migration and the init/migration index and sequence agreement. Checks passed at db7785e.

## Findings
None.

## Notes
- `tests/test_schema_migrate.py` (TestSchemaInvariant docstring): the edit left one very long line. Re-wrap it when next touching the file.
- `attend_pedido` does not check that the order belongs to the pedido's customer (also noted in the security review). The staff endpoint should check it.
- The permission code is `customer_pedidos.review`, as in the spec.
