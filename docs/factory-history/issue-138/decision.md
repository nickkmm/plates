ESCALATE

## Summary
- Adds the `/api/production-orders` JSON API: a filtered list, one order's detail and `POST .../events` to advance or undo a step. It follows the customers API pattern.
- The step-permission rule (`_may_advance` / `_may_undo`) moved from `routes.py` into `service.may_advance` / `may_undo`. The Jinja board and the API now share it.
- Gate PASS (2213 tests), and the code and security reviews both PASS with no findings. The contract, the generated client and the docs are updated.
- Escalated because the change adds permission-guarded routes and moves the production step-permission logic. The project asks a person to check route-permission changes before merging.

## Why
Every spec criterion is met and backed by named tests, round 1 is clean, and the diff stays inside intake's Scope: no migration, environment variable, Docker or CI change, and no new dependency. The change does touch route permissions, though. It adds three `@permission_required` endpoints and moves the rule that decides who may advance or undo each production step. Under this project's rules, that needs a person's check before merging.

## Acceptance criteria
1. 401 without a token, and the admin list has the 8 keys: met (`TestList::test_no_token_is_401` and `test_lists_every_order_with_its_summary_fields` pass in the gate run).
2. Status, customer, delivery-range and `q` filters, plus 400 `invalid_filter`: met (the filter tests in `tests/api/test_production_api.py`).
3. `delivered_since` defaults to today in Colombia time and can be widened: met (`test_delivered_today_by_default_and_earlier_with_delivered_since`).
4. The detail has the header, plates, typed timeline and `declaration_ids`, with no `unit_price`, and an unknown id gives 404: met (`TestDetail`). I also read `_order_out` in `app/production/api.py`, and it builds no price field.
5. The production user can advance from pending, and a request without `X-Requested-With` gets 403: met (tests named in build.md; the shared check is an app-wide `before_request`, confirmed by the security review).
6. The point-of-sale step rules hold: met (the `test_point_of_sale_*` tests). Spot-checked: `may_advance` / `may_undo` in `app/production/service.py` match the removed `_may_advance` / `_may_undo` exactly. `has_permission(code)` was `code in signed_in_user().perms`, and that is now passed in directly.
7. A stale `expected_status` gives 409 `status_changed` with `current_status` and writes no event: met (`test_stale_expected_status_is_409`; in `api.py` the service's ValueError is caught before any commit).
8. Bad bodies give 400 `invalid_body`: met (`test_invalid_body_is_400`; `api.py` checks for a non-dict body, then validates with a strict model).
9. A custom role without the permission gets 403: met (the `test_needs_*` tests).
10. The contract and client are regenerated: met (`openapi_export --check` exits 0, `gen:api:check` passes, and `test_openapi.py` is in the passing suite).
11. `tests/web/test_production.py` is unchanged and still passes, and `_may_*` is gone: met (I ran `rg "_may_advance|_may_undo" app` and it finds nothing).
12. The docs tables are added: met (`docs/WEB.md` and `docs/PRODUCTION.md` are in the diff).

## For the human
Recommendation: don't merge yet

The work looks correct and complete, and the gate and both reviews pass. Before merging, please check the route-permission changes yourself. The project requires that for anything touching user roles and route permissions, and merging deploys to production.

What to check:
- `app/production/service.py`: `may_advance` / `may_undo` must keep exactly the old rules. `production.manage` makes every step; `production.deliver` only makes ready -> delivered and undoes a delivery.
- `app/production/routes.py`: the Jinja board's `_move` and `_render_detail` now call those helpers with `signed_in_user().perms`.
- `app/production/api.py`: the POST uses `@permission_required(production.manage, production.deliver)` ("any of"), then the per-step check on the posted `expected_status`. A user who sends a false `expected_status` is stopped by the service's conditional UPDATE, which answers 409. Also check the `csrf.exempt` registration in `app/web/app.py`.
- One product behavior to confirm: delivered orders are listed only from the start of the current Colombia day, judged by `status_changed_at`, unless `delivered_since` is given. Historical delivered orders without events fall back to `created_at`.

If those look right, merge.
