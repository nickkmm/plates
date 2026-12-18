ESCALATE

## Summary
- The /orders panel gains *Editar* (an RHF + Zod form over `PUT /api/orders/{id}`), *Entregar* (the production `DeliveryPanel`) and *Eliminar pedido* (a `ConfirmDialog` + `DELETE`). Each one shows only with its permission.
- The Flask edit page, its save and `/records/delete` are removed, along with `record_detail.html` and `_production_badge.html`. `/records/<id>/edit` now 301s to `/orders?order=<id>` in both nginx and `next.config.ts`.
- Round 1: the gate passed (2549 pytest tests) and all four reviews passed with no findings. The builder reports that Vitest (654 tests), Playwright (14 tests), the build and the Storybook a11y scan all pass.
- Every spec criterion is met. I am escalating because a person always merges in this project. The change also touches production nginx config, route permissions and the plate prices sent on save, which this project requires a person to check.

## Why
The build matches the spec and stays inside intake's Scope. I spot-checked several criteria: `records.py` now defines only the two `/records/search-pdf` routes, `record_detail.html` is gone, the plural text of `deleteDescription` matches the spec, `toOrderUpdate` sends the whole order, and the leftover references to the removed routes are only history and redirect mentions. Still, the change edits `deploy/nginx/routes/orders.conf`, which deploys to production. It removes permission-guarded routes and lowers the guarded-route floor in `test_token_flow.py` from 50 to 45. It also decides which plate prices go out on save (tariff prefill, the batch split copying the saved price). The project rules say a person must check changes like these before merging.

## Acceptance criteria
1. Actions per permission and status: met. Vitest panel cases are reported, and `git grep "records/" frontend/src` finds only the search-pdf link, per build.md.
2. Edit Forma de pago and a plate's Tipo, then one PUT, the toast and the list update: met (Playwright (a), reported passing).
3. A 400 field error appears under row 1's Placa, and 404/409/network failures show in a banner: met (Vitest).
4. A new row's Valor is prefilled from the tariff and editable, and a saved row's Valor is read-only: met (Vitest and stories).
5. Removing a saved plate asks first and removing a new one doesn't: met (Vitest).
6. *Separar en N placas*: met. The split and mapping unit tests pass, and `toOrderUpdate` maps every line.
7. Delete confirmation with real plurals, the DELETE, closing the panel, the toast, and the 409 banner: met. I checked the `deleteDescription` text myself.
8. *Entregar* leads to the Entrega block with the signature: met (Playwright (c)).
9. axe is clean in edit mode and on the delete dialog, light and dark: met (4 Playwright tests).
10. The Flask routes and template are gone and the old routes give 404/405: met. I checked this myself: `grep "@bp\."` shows only search-pdf, the template file is absent, and the new web test exists.
11. nginx 301s `/records/42/edit` to `/orders?order=42` and leaves search-pdf on Flask: met. I checked the regex `^/records/(\d+)(?:/edit)?$`, the `next.config.ts` mirror and `test_nginx_conf.py`.
12. Leftover mentions of the removed routes are only history and redirect lines, and CLAUDE.md is updated: met. I checked this with git grep myself.
13. openapi.json and the typed client are regenerated, and lint, typecheck, test and build pass: met, per build.md. The gate covers the Python side.
14. The PR description has the Review checklist and the improvements list: met, per build.md. I did not open PR #271 myself.

## For the human
Recommendation: don't merge yet

The work looks complete and well tested, and nothing in it looks wrong. Under this project's rules it needs your eyes first, for these reasons:

1. **Production nginx config.** `deploy/nginx/routes/orders.conf` widens the redirect regex to `^/records/(\d+)(?:/edit)?$`. Confirm that `/records/search-pdf` still reaches Flask on the VPS after deploy (`tests/test_nginx_conf.py` asserts it).
2. **Route permissions.** Three permission-guarded Flask routes are removed, and `tests/web/test_token_flow.py` lowers its floor of guarded routes from 50 to 45 (47 remain). A `records.view`-only user loses the Flask read-only edit page, but the panel already shows the same data. The buttons are gated with `orders.capture`, `production.deliver` and `records.delete`, and the API still enforces each one (`app/orders/api.py`).
3. **Prices.** New rows send the tariff-prefilled `unit_price`, and *Separar en N placas* copies the saved row's price onto the new rows so the order total stays the same (spec Assumption, based on SIIGO_INTEGRATION 5.7). Saved rows send `unit_price: null` and new rows send `id: null` instead of leaving the keys out. The builder says the API treats null like an absent key. Confirm both.
4. **Visual check.** No reviewer took screenshots of the logged-in screen. The builder's UX audit says it did, at 375 and 1280 px in light and dark. Open `/orders?order=<id>` locally in edit mode and run one save, one delete and one delivery before merging.
5. **Audit log (pre-existing).** The security review notes that the removed Flask save called `service.log_updated_order`. Check whether `PUT /api/orders/{id}` writes the same audit line, since it is now the only edit path.

Files to look at: `deploy/nginx/routes/orders.conf`, `frontend/next.config.ts`, `tests/web/test_token_flow.py`, `app/orders/routes/records.py`, `frontend/src/features/orders/order-edit-schema.ts` (`toOrderUpdate`, `splitBatchLine`), `frontend/src/features/orders/components/order-panel.tsx`, `frontend/src/features/orders/components/order-panel-actions.tsx`, `app/orders/api.py`.
