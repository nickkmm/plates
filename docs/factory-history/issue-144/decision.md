ESCALATE

## Summary
- Issue #144: the production order detail moves from the Flask page `/produccion/<id>` to a side panel on the Next `/production` board (`?order=<id>`). The Flask detail, its two photo routes and its template are deleted.
- `GET /api/production-orders/{id}` now also returns the linked declarations (declarant name, document, phone, ownership cards, photo flags, no file paths) and each plate's `material`.
- nginx `production.conf` gains a relative 301 from `/produccion/<id>` to `/production?order=<id>`. Docs, `openapi.json` and the typed client are updated.
- Round 3: gate PASS on cc6127b (2370 passed). All four reviews PASS.
- Recommendation: don't merge yet. The change edits nginx routing config and now sends personal data from the public declaration form through a new API path. Both need a person to check them before deploy.

## Why
Every acceptance criterion has convincing evidence, and the round-3 gate and all four reviews pass. But the change edits hosting config (`deploy/nginx/routes/production.conf`) and adds declarants' personal data (document number, phone) to the production order API. The security review leaves one open note about that data: the step-permission POST endpoints also return it. The project rules call for a person to check changes that touch the declaration form's personal data and route permissions.

## Acceptance criteria
1. Declarations, flags, cards, `is_loss`, `material`, no `_path`: met. `TestDetailDeclarations` passes in the full gate. I spot-checked `_declarations_out` in `app/production/api.py`: it returns booleans built from the `*_path` columns, never the paths, and reuses the existing parameterized repository queries.
2. `ProductionDeclarationOut` / `ProductionDeclarationCardOut` in `openapi.json` and `schema.d.ts`: met. `test_openapi.py` is in the passing gate, and build.md reports `gen:api:check` passing.
3. No Flask route under `/produccion`: met. `routes.py` and `production_detail.html` are deleted and the blueprint is no longer registered in `app/web/app.py`. I searched `app/` for "produccion": it only appears in docstrings. `TestRetiredDetail` passes.
4. `TestBadges` with `/production?order=<id>`: met (full gate).
5. nginx block: met. I read `production.conf`: `location ~ ^/produccion/(\d+)$ { absolute_redirect off; return 301 /production?order=$1; }`, with the two existing blocks unchanged. `tests/test_nginx_conf.py` was updated and passes.
6. Panel opens and closes by URL and reopens on reload: met (Playwright, 18 passed, per build.md).
7. Signed delivery vs. legacy text: met (Playwright).
8. A `production.view` user opens the photo zoom and sees no step buttons and no PDF link: met (Playwright).
9. Card number and list row open the panel without a page load, and `frontend/src` has no "produccion/" link: met (Playwright `sameDocument` check, Vitest).
10. *Entregar* opens DeliveryPanel, and undoing a delivery asks for confirmation first: met (Vitest).
11. Stories for each new presentational component: met. The Storybook a11y run passed 48 checks in light and dark.
12. Axe is clean on the open panel in light and dark: met (Playwright).
13. Docs no longer describe the Flask detail: met, per build.md and the diff of `docs/PRODUCTION.md`, `FRONTEND.md`, `WEB.md`, `MIGRATION_PLAN.md`, `deploy/nginx/routes/README.md`, `README.md` and `CLAUDE.md`.
14. PR #250 has the Review checklist and the improvements list: met, per build.md. Confirm it on the PR.

## For the human
Recommendation: don't merge yet

The work looks complete and well tested. I'm holding the merge because of two project rules, not because of a defect:

1. **Personal data from the public declaration form.** `GET /api/production-orders/{id}` now returns the declarant's name, document type and number, and phone, plus the ownership card fields, to `production.view` users. This matches what the deleted Jinja page already showed them, but it is a new API path for that data. The security review's open note: `POST /api/production-orders/{id}/events` and `/delivery` accept `production.manage` / `production.deliver` alone and return the full `ProductionOrderOut`. So a role with a step permission but without `production.view` would get the declarant's document number and phone. Decide whether that is acceptable for now (current roles grant view together with the step permissions) or should be fixed first: require `production.view` on those POSTs, or return a slimmer model. Files: `app/production/api.py` (`_declarations_out`, `create_production_event`, `create_production_delivery`), `app/production/schemas.py`.
2. **nginx routing.** The deploy applies the new `location ~ ^/produccion/(\d+)$` 301 in `deploy/nginx/routes/production.conf`. After this merge, the old declaration-photo URLs under `/produccion/<id>/declarations/...` reach Flask and get a 404, by design. Check that nothing outside the deleted page links to them.
3. Optional follow-ups the reviewers left open, none of them blocking: the plates table at 375 px gets cut off at the edge with no fade hint (`order-plates-table.tsx`); the list view is 31 px wider than the 375 px viewport, which predates this branch (`production-table.tsx`); no test covers the signature load-error state or a card without a reason. The composed signed-in panel was not viewed by the UI reviewer, only by Playwright with stubs. Open `/production?order=<id>` on the local stack once before merging.

No migrations, environment variables, docker-compose, Dockerfile, CI or dependency changes.
