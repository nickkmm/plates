ESCALATE

## Summary
- Builds the Next.js duplicates review at `/orders/duplicates` (split pane, comparison against every match, inline *Editar*, *No es duplicado* with *Deshacer*, *Eliminar* with confirmation) on the existing `/api/plates`. There is no API, schema or migration change.
- Retires the Jinja `/review`: its template, its routes and their tests are deleted. A new nginx route file sends `/orders/duplicates` to Next and 301s `/review` to it. Every menu, *Inicio* and point-of-sale link now points to the new URL.
- Gate round 1 passed (2780 pytest tests, ruff, mypy). All four reviews (code, security, UI, UX) passed with no findings. The branch is level with `origin/main` and merges cleanly.
- I'm escalating as always. The change edits deploy routing (nginx) and touches route permissions (a permission-gated Flask route goes away and the access tests move to `/api/plates`). CLAUDE.md still describes the old `review.py`.

## Why
Every acceptance criterion except spec criterion 17 has convincing evidence. I checked several myself: the three files are gone, `git grep review\.review` finds nothing, `duplicates.conf` has exactly the two locations, and `openapi.json`, the migrations, `init.sql` and the deploy files are untouched. `toEditBody` and `activeNavEntry` match the spec. Criterion 17 is only partly met: CLAUDE.md, which the factory may not edit, still lists `app/orders/routes/review.py` and `/review`. The change also adds an nginx route file and alters which routes are permission-gated. In this project both of those need a person to check them before merging.

## Acceptance criteria
1. No es duplicado, next plate and Deshacer (also for the last plate): met. e2e tests in `frontend/e2e/duplicates.spec.ts` per build.md.
2. Eliminar asks first, Cancelar sends nothing, the cleared match is skipped: met (e2e).
3. Inline Editar, a 400 shown under Placa, a valid save moves on: met (e2e).
4. Edit body has only is_voided plus the changed fields, and a cleared number is null: met. Unit test, and I read `toEditBody` in `features/duplicates/schemas.ts`.
5. Each of the six fields is marked "Diferente" when it differs: met (unit, and `comparePlates` read).
6. Three matches, no match, the Anulada badge: met (unit).
7. `?plate=` deep link, and an id outside the queue: met (e2e).
8. Keyboard (Up/Down, E, N, Supr, ignored while typing or with the dialog open, focus after N): met (e2e).
9. A 404 refreshes the list; a network error and a 403 keep the plate open: met (e2e and unit).
10. Without the permission, no `/api/plates` request: met (e2e and unit).
11. axe clean in light and dark in three states, no overflow at 375 px: met (e2e). The UI reviewer did not take screenshots.
12. nginx conf test: met. I read `deploy/nginx/routes/duplicates.conf`: exactly the two locations, relative 301.
13. Nav entry and most-specific active entry: met (unit). I read the `nav.ts` diff.
14. Dashboard link and Jinja menu test: met (`test_dashboard_api.py`, `TestDuplicatesNav`).
15. Old files gone, no `review.review`, Flask answers 404: met. I checked with ls and git grep.
16. No openapi, migration or init.sql diff: met (checked).
17. `/review` appears only as the old URL or history in docs, README and CLAUDE.md: partly met. `docs/` and README are updated. CLAUDE.md still lists `review.py` under `app/orders/routes/` and says the plate writes are shared with `/review`. It's a protected file, so the builder left this as a follow-up.
18. Review checklist, parity list and improvements in build.md: met.

## For the human
Recommendation: don't merge yet. The work itself looks complete and clean, but by this project's rules a person has to check the following first:

1. **Route permissions.** The permission-gated Flask `/review` GET and POST routes are deleted. Access to plate writes now goes only through `/api/plates` (still `duplicates.review`). Confirm the moved access tests still cover the roles you care about: `tests/web/test_roles.py` (`TestDuplicatesNav` and the `/api/plates` cases), `tests/web/test_permissions.py`, and `tests/web/test_csrf.py` (the CSRF case moved to `/records/<id>/save`).
2. **Deploy routing.** Check that `deploy/nginx/routes/duplicates.conf` fits next to `orders.conf` (exact-match `location = /orders/duplicates` beside the `/orders` routing from #153). After deploy, confirm `/review` redirects and `/orders/duplicates` loads in production.
3. **Visual check.** No reviewer opened the screen in a browser. Open `/orders/duplicates` locally at 375 px and 1280 px, in light and dark. Look at the three-column comparison table (`frontend/src/features/duplicates/components/plate-comparison.tsx`). Also check the list's own scroll region at lg (`duplicates-view.tsx`), which the UI review flagged as a possible nested scrollbar.
4. **CLAUDE.md follow-up.** Update its `app/orders/` paragraph: remove `review.py` and `/review`, and mention `/orders/duplicates`. Do this in a separate non-factory PR, or in this one before merging.

If those checks are fine, it's ready to merge.
