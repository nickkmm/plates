VERDICT: PASS

## Summary
- Matches spec.md: the number is taken by one `UPDATE ... RETURNING` right before `process_rows`, on the caller's transaction, and stamped on every row.
- `replace` and ALISTAMIENTO are refused before any write; without the counter row it is a 409 and the rollback saves nothing.
- Flag off keeps the old path; the diff changes no existing backend test expectation.
- The cutover command, migration 0030, `init.sql`, `TABLES`, the contract and the docs agree with each other.
- Checked against the running app (flag on, port 5991): settings 200/401 and both 400 refusals. A successful save was not run there, to leave the local database alone; the API and two-connection tests cover it.

## Findings
None.

## Notes
- `app/orders/service.py`, docstring of `create_order`: it lists the checks "in this order", and that list doesn't mention the two refusals that now come first with the flag on, nor that step 5's number collision is skipped. `docs/DOMAINS.md` does say it.
- `frontend/src/features/orders/components/order-new-skeleton.tsx` has no newline at the end of the file.
- No lock-order problem found: a save takes the customer pedido and customer locks before the counter, and two saves for the same declaration wait on the counter, then the second is refused when it links.
