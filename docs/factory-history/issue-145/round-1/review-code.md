VERDICT: PASS

## Summary
- Adds the read-only /api/orders API (list, detail, xlsx export) following the production API pattern, with thin routes and the logic in the orders service.
- The totals rule (live plates only, NULL prices skipped, whole pesos rounded half up) has one SQL home, `list_orders` / `get_order_list_row`. The detail reuses it, and the existing /records and /ingest queries are untouched.
- The production delivery block and `PRODUCTION_STATUS_LABELS` moved to `app/production/service.py`, and both APIs and the Jinja pages call them from there. The declarations service gets a small wrapper.
- Permissions follow the spec: orders.capture alone only reaches the exact-lookup list, and the detail and export need records.view. The filters, error messages and file name match the spec.
- Contract files, tests (47 new), docs and CLAUDE.md are updated, and checks passed.

## Findings
None.

## Notes
- Export cells hold free text (customer, order number). A value starting with `=` would be read as a formula by Excel. This is the same trust level as the rest of the app, so it is not blocking.
- `_blank` is defined in both `app/orders/api.py` and `app/orders/service.py`. It is a tiny duplicate and could be shared later.
