ESCALATE

## Summary
- Moves the inventory screen to `GET /api/inventory` and `POST /api/blank-preparations`, adds a Next `/inventory` screen and deletes the Jinja page, its routes and its tests.
- Gate PASS on ce8f7da: ruff, mypy and 2082 pytest tests. All four reviews (code, security, UI, UX) are PASS with no findings.
- All 12 acceptance criteria are met, and the docs are updated. There is no migration, no env var and no new dependency.
- I'm escalating because the change adds an nginx route file (`deploy/nginx/routes/inventory.conf`) and changes route permissions: two new endpoints are gated by `inventory.manage`, and the nav entry changed.
- Recommendation: don't merge yet. First check the permissions and nginx routing, and look at the screen in a browser.

## Why
The code meets the spec and every automated check passes. However, the change touches route permissions and deploy routing (nginx), and this project requires a person to check both before anything reaches main, because main deploys to production. The UI reviewer also could not load the page, so nobody outside the builder has seen the screen.

## Acceptance criteria
1. GET /api/inventory: 200 with its shape and no-store, plus 401 and 403. Met: `TestInventory` in tests/api/test_inventory_api.py passes in the gate. I read `app/inventory/api.py`: it uses `@permission_required("inventory.manage")` and the no-store `after_request`.
2. POST /api/blank-preparations: 201, the recalculated stock, every validation message, `invalid_body`, `missing_requested_with`, 401 and 403. Met: `TestCreate` passes, and the code reviewer matched the messages to the spec line by line.
3. openapi.json and `gen:api:check`: met. `openapi.json` and `schema.d.ts` were regenerated, and test_openapi passes in the gate.
4. The three files are deleted and the old names are gone. Met: I checked myself that `ls` reports all three missing and the `rg` search finds nothing.
5. Flask 404s on the old pages, the landing URL and the nav href. Met: `TestInventoryScreenIsNext` and `TestSeveralRoles` in tests/web/test_permissions.py (I read the diff).
6. nginx `inventory.conf`: met. I read the file: it is only `location = /inventory { proxy_pass $front; }`, and test_nginx_conf passes.
7. `nav.ts` has `legacy: false`: met (I checked it myself).
8. Playwright e2e: met according to build.md (21 passed in inventory and shell). The gate does not run e2e.
9. Manual screen checks: met according to the builder's screenshots and e2e runs. The UI and UX reviewers could not open the page.
10. Front-end lint, typecheck, tests, build and stories: met according to build.md (193 Vitest tests, 40 Storybook a11y checks).
11. Docs: met. WEB.md, FRONTEND.md and the nginx README were updated.
12. PR description: met. I read PR #237: it has the 6-point "Review checklist" and the improvements list.

## For the human
Recommendation: don't merge yet.

Please check these before merging:
1. **Route permissions.** Confirm that `inventory.manage` is the right permission for both endpoints, and that the nav entry now uses the literal path `/inventory`. Files: `app/inventory/api.py`, `app/web/navigation.py`, `app/web/app.py` (the blueprint is CSRF-exempt and relies on the `X-Requested-With` check instead), `tests/web/test_permissions.py`, `tests/web/test_roles.py`.
2. **nginx routing (deploy config).** `deploy/nginx/routes/inventory.conf` sends `/inventory` to Next. Once deployed, check that `/inventory` reaches the Next screen and that `/api/inventory` still reaches Flask. Note that the old `POST /inventory/alistado` now returns 404: the issue asked for redirects for old Spanish URLs, but the spec decided none are needed, because that path was only a form target.
3. **Look at the screen.** The UI reviewer could not run the browser audit (no node_modules or agent-browser), so only the builder has seen it. Run the PR locally with an `inventory.manage` user. Check the cards (including a negative available), the "Registrar alistamiento" panel, a real registration that updates the stock, and both light and dark mode.
4. Small copy points from the reviews, your call: the negative warning reads "Faltan alistamientos por registrar", and "Fecha" and "Alistado por" don't say they are optional. Fecha is now prefilled with today, where the old form left it empty.

Files to look at: `app/inventory/api.py`, `app/inventory/service.py`, `app/inventory/repository.py` (`insert_blank_preparation` now uses RETURNING and is also used by /ingest), `deploy/nginx/routes/inventory.conf`, `app/web/navigation.py`, `frontend/src/features/inventory/`.
