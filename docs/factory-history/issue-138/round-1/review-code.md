VERDICT: PASS

## Summary
- Adds the production orders JSON API (list, detail, POST events) in `app/production/api.py` and `schemas.py`, following the customers API pattern.
- Step permissions moved into `service.may_advance` / `may_undo`. The Jinja board uses them and behaves as before.
- Repository gains `search_production_orders`, `get_production_order` and `list_production_plates`. The `q` condition and the status-changed expression are shared with the existing list.
- The check order, the 409 `status_changed` with `current_status`, the Colombia-time `delivered_since` window, the contract updates, tests and docs all match the spec. Checks passed (2213 tests).

## Findings
None.

## Notes
- `status=pending,,ready` answers 400 because the empty part is not a valid status. This is acceptable and strict.
- A voided-plates-only order returns an empty `plates` list on the board, but those orders are excluded anyway.
