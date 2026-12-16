STATUS: READY

# Build: Build the Inicio home dashboard and its summary API

## Summary
- Every sign-in without `next` now lands on *Inicio* (`/`), a read-only dashboard fed by one request, `GET /api/dashboard`.
- Each block and KPI is computed and sent only to users who hold its permission. The dashboard package has no SQL, and there is no migration.
- *Inicio* is the first sidebar entry and is in the palette. A user with no block gets a link to their first screen, with no request made.
- `/production` accepts `status` and `overdue=true` in the URL, so the dashboard links open the board with the same orders they count.
- Round 2: the UI review's one finding (the middle dot in the chart tooltip) was not applied, because issue #164 gives that exact text. Two review notes were fixed. See the Log.
- Draft PR: https://github.com/nickkmm/plates/pull/260. The owner has two things to confirm: the threshold of 50 per lámina category, and the tooltip's wording.

## Changes
**Back end**
- `app/dashboard/` (new): `api.py` (`GET /api/dashboard`, `@authenticated`, `no-store`), `schemas.py`, and `service.py`, which composes the blocks from the other domains' services.
- `app/production/`, `app/orders/`, `app/cash_summary/`, `app/declarations/`, `app/inventory/`: the new counts and "latest" reads, each in the domain that owns the data. `LOW_STOCK_THRESHOLDS` is in the inventory service.
- `app/web/app.py` registers the blueprint and exempts it from CSRF. The docstrings of `app/shared/auth.py` and `app/web/navigation.py` describe the new landing.
- `openapi.json` and `frontend/src/lib/api/schema.d.ts` regenerated.

**Front end**
- `features/dashboard/` (new): `useDashboard`, the head, KPI tiles, production steps, attention list, activity feed, SVG chart with table view, lámina stock, and a skeleton, error and error boundary per block.
- `features/shell/`: `HOME_ITEM` in the sidebar and palette, `AppLink` / `isLegacyHref` (plain link or router, from the `legacy` flags). `LandingRedirect` and `landingHref` are gone.
- `features/production/`: the `status` and `overdue` URL filters with their removable text, and `STATUS_TONES` in its own file. `url-state.ts` imports from `nuqs/server`, because the feature's index is also read by server pages.
- `lib/format.ts` and `lib/dates.ts`: number, long date, day-month, relative time and Bogota hour.

**Docs**: `docs/FRONTEND.md`, `MIGRATION_PLAN.md`, `WEB.md`, `ARCHITECTURE.md`, `CLAUDE.md`, `frontend/README.md`, `deploy/nginx/routes/README.md` and the `shell.conf` comment.

## Design plan
- **Page pattern:** Dashboard / Overview. Read-only, no filters, four KPI tiles, every action links out.
- **Colour:** project tokens only. White or ink cards on the page background, danger only for overdue deliveries and low stock, brand yellow only for the active bar.
- **Type:** system stack. Greeting 24 px semibold, KPI figures 20 to 24 px, body 14 px, axis 12 px.
- **Layout:** left aligned.
```
Greeting, date                       [Cuadre de hoy]
[KPI] [KPI] [KPI] [KPI]
Producción            | Placas registradas (chart)
Requiere atención     | Láminas
Actividad reciente    |
```
- **Memorable element:** the highlighted bar is yellow with an ink border, like a Colombian plate. Everything else stays quiet.
- **Revised against the generic version:** no sparklines, icon chips or trend arrows in the tiles. The order within the columns was changed so that on a phone production and attention come before the feed and the chart.

**References (21st.dev, ideas only, no code):** App Dashboard Layout (page order), Stats cards (tile hierarchy), Trend Card (active bar), Recent Activity Card (feed rows), API Usage Meter Card (stock against a limit). URLs are in the spec.

## Acceptance criteria
1. [x] Blocks by exact key sets, per role, and 401: `tests/api/test_dashboard_api.py` passes.
2. [x] 14 Colombia days, quantities, voided and annulled: same file.
3. [x] `cash_today` equals `GET /api/cash-summary`: same file.
4. [x] Overdue rules: same file.
5. [x] Low stock at 49 and not at 50, negative stock as is: same file.
6. [x] Activity order, limit, sources, actors and UTC offset: same file.
7. [x] Same number of queries with 1 and 50 orders, at most 20: same file.
8. [x] The first grep finds nothing in `app/dashboard`. The second finds only the package and `app/web/app.py`.
9. [x] `dashboard.spec.ts`: landing after login, every block for an admin, no cash for a production-only user.
10. [x] `dashboard.spec.ts`: status and overdue links, the request to the API, and *Limpiar filtros*.
11. [x] `dashboard.spec.ts`: table of 14 days, chart by keyboard, axe in light and dark at 1280, 768 and 375 px, no sideways scroll.
12. [x] `frontend/test/dashboard.test.tsx`: failed first load, a block that throws, failed refresh.
13. [x] Same file: "Sin permisos" and "Ir a Punto de venta", neither with a request.
14. [x] `shell.test.tsx`, `shell-nav.test.ts` and `dashboard.test.tsx`: first entry, palette, plain and router links.
15. [x] `dashboard.test.tsx` and `format.test.ts`: plurals, greeting boundaries, long date, relative time.
16. [x] `test_openapi.py` and `npm run gen:api:check` pass.
17. [x] `lint`, `typecheck`, `test -- --run` (380 tests) and `build` pass. `package.json` is unchanged.
18. [x] The docs listed under Changes contain the described text.
19. [x] PR #260 has the "Review checklist" and the improvements with their reasons.

## Validation
Round 2, after its two small changes:
- `npm run typecheck`, ESLint on `features/dashboard` and `dashboard.test.tsx` (27 tests): passed.
- `gate --quick tests/api/test_dashboard_api.py`: passed, with ruff and mypy.
- The e2e specs and the screenshots were not repeated: the tile change swaps classes that add up to the same spacing.

Round 1, on commit 6ee0d10 (its gate also passed the full `checks.sh`, 2733 tests), after merging `origin/main` (#256 and #258):
- `npm run lint && npm run typecheck && npm run test -- --run && npm run gen:api:check && npm run build`: passed.
- `gate --quick` on `test_dashboard_api.py`, `test_openapi.py`, `test_inventory_service.py` and `test_nginx_conf.py`: passed, with ruff and mypy.
- Playwright `dashboard`, `shell` and `production` specs against the production build: 41 passed.

Before that merge, not repeated since:
- `gate --quick` on `tests/core/db`, the production and cash summary API tests and the permission tests: all passed. The one failure in that run was the expected-operations list of `test_openapi.py`, fixed since.
- Storybook axe scan of the dashboard, shell and filter stories: 108 passed.

Not run or not complete:
- A wider `gate --quick` (`tests/api tests/core/db tests/web`) on the final commit was stopped at about 24 % with no failures. Postgres was slow because other jobs' suites were using it at the same time. The Stop hook runs the full suite.
- `login.spec.ts` was updated but not run: it needs the full compose stack.
- On `next dev` the e2e specs had many failures by timeout while pages compiled for the first time, in a run that also had the `nuqs` import bug (fixed). They were not run again on `next dev`, only against `next start`.
- `agent-browser` is not installed here, so the page was checked with Playwright scripts.

## UX audit
Scope: `/` and the filter row of `/production`
Profile: .ux-profile.md
Install root: .claude/skills/

### Hard gate
1. Banned anti-aesthetics: pass. No gradients, blur or decorative pills. The middle dot in "23 placas · 26/11" is on the profile's ban list, but it is the owner's wording in issue #164, which ranks above the profile.
2. Modal where inline was required: n/a, read-only page.
3. Single-field rename: n/a.
4. Destructive confirmation: n/a.
5. Copy: pass. Spanish, verb first on actions, no blame. *Cuadre de hoy* is the spec's label.
6. Validation on blur: n/a, no form.
7. Motion: pass. Only the existing skeleton pulse and tooltip fade.
8. Page pattern: pass, Dashboard / Overview.
9. Overflow: pass. scrollWidth equals clientWidth at 375, 768 and 1280 px. Links and buttons are at least 44 px high. The chart bars are about 20 px wide, with the table as the alternative.
10. Visual finish: pass, scored from the screenshots.

### Visual
Screenshots looked at: `/` at 1280 (light and dark), 768 and 375 px, plus the loading, failed and empty-chart states; `/production?overdue=true` at 1280 and `?status=ready` at 375 px dark. They are not attached, because some show real local data.
60-30-10 estimate: neutral page and cards, ink text, yellow only on the active entry and bar.

### Domain skills
| Skill | Result | Evidence |
|---|---|---|
| page-patterns, viewports, surfaces, anti-slop | pass | gate rows 1, 8, 9, 10 |
| colour-palette, typography, spacing | pass | tokens only; primary text at 14 px or more; screenshots |
| keyboard | pass | chart by arrows, Home, End and Escape; visible focus |
| loaders | pass | skeletons with the shape of each block, no full-page spinner |
| empty-states | pass | "Todo al día", "Sin actividad reciente" (texts fixed by the spec) |
| errors, verbs | pass | message and *Reintentar* in each block |
| icon-buttons, labels | pass | the remove-filter button has an accessible name |
| motion, transitions, reduced-motion | pass | no new animation |
| forms, defaults | n/a | nothing to fill in |

### Fixes applied
- Two tooltips overlapped while moving between bars: the closed one is now unmounted at once.
- Uneven space under the KPI figures and in the block headers.

### Unproven
- Screen reader output was not tested with a real screen reader.

## Log
### Round 1
- Built the API, the screen, the navigation entry, the board filters, the tests and the docs.
- `next build` failed because the production index pulled `nuqs` into a server page: `url-state.ts` now imports from `nuqs/server`.
- Merged `origin/main` twice. The conflicts were the `app/web/app.py` docstring and the generated contract, which was regenerated.
- #255 and #257 are still open, so the links use `/records/<id>` and `/declaraciones`.

### Round 2
UI review (`VERDICT: CHANGES`):
1. **Middle dot in "23 placas · 26/11": not changed.** Issue #164 gives the tooltip as "23 placas · 26/11", and spec requirement 23 repeats it. `docs/FRONTEND.md`, "Design workflow", sets the precedence: what the owner asks for, then that document, then `.ux-profile.md`. The owner's wording therefore wins over the profile's ban. The PR asks the owner to choose under "To confirm"; "23 placas, 26/11" would be a one-line change plus its tests.

Optional notes:
- KPI tiles (UI): the negative margin is gone. The tile uses a smaller bottom padding, which adds up to the same spacing.
- `app/dashboard/__init__.py` (security): its docstring was a copy of the cash summary one. It now describes this package.
- Board column scroller not reachable by keyboard at 375 px (UI): this branch did not touch it, so it is listed as a follow-up in the PR.
- Stock bar in dark mode and bar tone in light mode (UI): not changed. The stock bar matches the one on the inventory screen, and the review marks the chart tone as taste.
- Links to the screens that #255 and #257 move (code): already a follow-up in the PR. Both are still open.
