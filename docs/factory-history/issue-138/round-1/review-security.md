VERDICT: PASS

## Summary
- Adds the staff-only `/api/production-orders` JSON API: a filtered list, one order's detail, and `POST .../events` to advance or undo a step.
- Access control holds. Both GETs require `production.view`. The POST requires `production.manage` or `production.deliver`, and then `may_advance` / `may_undo` decide the specific step before anything is written.
- The new `service.may_advance` / `may_undo` keep exactly the old `_may_advance` / `_may_undo` rules, now read from `signed_in_user().perms`, so the Jinja board is no weaker.
- Every new SQL statement is parameterized. The CSRF exemption is matched by the shared `X-Requested-With` check. The responses leave out prices, payment, receipts, signatures and PDFs.
- No secrets, data files or new dependencies are committed.

## Findings
None.

## Notes
- `app/production/api.py`: the blueprint is `csrf.exempt` in `app/web/app.py`, like every other API blueprint. `app/shared/api.py` `_require_requested_with` runs as an app-wide `before_request` for POST under `/api/`, so a cross-site form cannot reach the POST. A test covers this (403 `missing_requested_with`).
- `permission_required(*STEP_PERMISSIONS)` accepts either code ("any of"). The step check runs on the posted `expected_status`, before the service. If a deliver-only user lies about `expected_status` (for example, posts `ready` while the order is `pending`), the service's conditional UPDATE refuses the step and the API answers 409 without writing anything. This matches the old `_move` flow.
- `app/production/repository.py` `search_production_orders`: the WHERE fragments are fixed strings, and every user value (statuses as `ANY(%s)`, customer, dates, q) goes in as a psycopg parameter. The sort direction comes from a fixed ASC/DESC choice. Status values are whitelisted against `PRODUCTION_STATUSES`, and dates are parsed with `date.fromisoformat`.
- `customer` and `q` do not escape the LIKE wildcards `%` and `_`. This is not an injection: it only widens the match for a signed-in staff user, and `q` already behaved this way.
- Data exposure matches the existing Jinja detail. Customer names (`requested_by`), plate numbers and `declaration_ids` are shown to `production.view` holders only. No ID numbers, phones, emails, prices or payment fields are returned. The 409 body carries only the service's fixed Spanish message and the current status.
- The log line (`production status: user=%s order_id=%s %s -> %s`) holds the staff username, the order id and status values, with no customer personal data. It is the same line `_move` writes.
- Responses are `Cache-Control: no-store`. A strict, extra-forbidding body model and a non-dict check reject malformed input with 400.
