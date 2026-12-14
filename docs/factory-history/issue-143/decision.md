ESCALATE

## Summary
- `/production` is now a Next.js kanban board: four columns, button and drag moves with Undo, delivery through the signed `DeliveryPanel`, a list view, filters in the URL and a wall-display mode.
- The Jinja board is deleted: `GET /produccion`, `POST .../advance` and `.../undo`, and `production.html`. `/produccion/<id>` stays on Flask and is now read-only.
- New nginx route `deploy/nginx/routes/production.conf` (`/production` goes to Next, `/produccion` gets a 301). Both navs and the post-login landing now point at `/production`.
- Gate PASS (2366 pytest tests, ruff, mypy). All four reviews PASS. The UI reviewer could not run a browser pass.
- Recommendation: don't merge yet. The change moves a live route in nginx and changes where a production user lands after login and who gates `/production`, so a person has to check it before it deploys.

## Why
Every acceptance criterion has convincing evidence, and the change stays inside intake's Scope. No migration, dependency, env var, compose or Dockerfile change. No API change. But the change edits hosting config (an nginx route file that ships to the VPS on merge). It also touches route permissions and login: the `production.view` gate for the board moves from Flask's `permission_required` to the Next screen plus the API, and `landing_url` changes. This project's rules say a person checks those before merging.

## Acceptance criteria
1. Advance by button and by drag, Deshacer returns it: met. build.md reports the passing Playwright tests by name, and the code review confirms them.
2. Lista para entregar opens the delivery panel, no `advance` post, the card lands in Entregada, and Deshacer posts `undo` from `delivered`: met. Named e2e tests in build.md.
3. Axe is clean in light and dark, and a view-only user sees no moves: met, per build.md. Not reproduced by any reviewer.
4. 30-second refetch under fake timers: met (`frontend/test/production-board.test.tsx`).
5. A 409 rolls the card back and shows the API's message: met (same file).
6. The grep finds nothing and `production.html` is gone: met. I spot-checked this: `grep` over `app tests` with `--include=*.py --include=*.html` exits 1. Without `--include`, stale untracked `__pycache__` files match, which is harmless.
7. The retired routes answer 404/405, and the detail is read-only with a `/production` back link: met. I read the diff of `routes.py` and `production_detail.html` (forms, error banner and `url_for('production.production')` removed), and `TestRetiredBoard` covers it.
8. `production.conf` has exactly the two locations: met. I read the file: `location = /production` proxies to `$front`, and `location = /produccion` returns a relative 301. Nothing is defined for `/produccion/`.
9. Both navs and the landing: met. `navigation.py` diff and `nav.ts` per build.md, plus pytest landing tests.
10. List view, wall display and URL filters each survive a reload: met per the builder's e2e runs on `next dev` with a stubbed API. The UI reviewer could not take screenshots.
11. Stories and `storybook:a11y`: met per build.md (627 passed).
12. Docs updated: met. The diff touches every listed doc plus `DOMAINS.md` and `MIGRATION_PLAN.md`, and `CLAUDE.md` describes the read-only detail.
13. The PR description has the Review checklist, the parity list and the improvements: met. I read PR #247's body.

I also checked that `mayAdvance` / `mayUndo` in `frontend/src/features/production/steps.ts` match `may_advance` / `may_undo` in `app/production/service.py` line for line.

## For the human
Recommendation: don't merge yet. Merge once you have checked the following:

1. **nginx route (hosting config).** `deploy/nginx/routes/production.conf`: on merge, `/production` goes to the Next container and `/produccion` returns a 301. Make sure that `/produccion/<id>` and its photo URLs still reach Flask behind the edge proxy, and that old bookmarks redirect properly.
2. **Route permission and login landing.** `app/web/navigation.py` (the nav entry is now a literal `/production`, and `landing_url` follows it), plus `frontend/src/features/shell/nav.ts` (`LANDING_ORDER`). Log in as a production-only user, as a point-of-sale user with `production.deliver`, and as a view-only user. Each should land correctly and see only the moves their permissions allow. The API still enforces `may_advance` / `may_undo`.
3. **Behaviour change in production.** Every delivery now needs a drawn signature: the unsigned Jinja "Marcar entregada" path is gone. The detail page `/produccion/<id>` no longer has state buttons. Confirm the staff are ready for this.
4. **Browser pass.** The UI and UX reviewers only read the code and did not run the screen. Open `/production` at 375 and 1280 px in light and dark, try a drag on a tablet, and try `?display=wall` on the wall screen. Their notes name `frontend/src/features/production/components/order-card.tsx` (link hit box) and `board-column.tsx` (sideways scroll on a phone).
5. Optional follow-up already recorded: `list_production_orders` and `count_by_production_status` in `app/production/repository.py` are now used only by their tests.

Files to look at: `deploy/nginx/routes/production.conf`, `app/production/routes.py`, `app/web/templates/production_detail.html`, `app/web/navigation.py`, `frontend/src/features/production/steps.ts`, `frontend/src/features/production/api/use-move-order.ts`, `frontend/src/features/production/components/production-board.tsx`.
