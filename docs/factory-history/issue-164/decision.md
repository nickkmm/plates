ESCALATE

## Summary
- The code is ready: round 2's gate passed on b9112dc, all four reviews pass, and CI is green on the same commit.
- Signed-in staff now land on *Inicio* (`/`), fed by the new read-only `GET /api/dashboard`. Each block is sent only with its permission.
- I re-ran the dashboard and contract API tests (30 passed) and the related Vitest files (86 passed).
- The recommendation is to wait because the PR changes where every login lands and adds a route that decides by permission what each user sees. The project's rules ask for a person to check that first.
- Two choices are yours: the low-stock threshold of 50 and the chart tooltip's wording.

## Why
I found no defect that needs another build round. The recommendation follows the project's rules for changes to login and route permissions, plus the threshold, which is a business decision. The updated `login.spec.ts` was never run, because it needs the full stack, so the real sign-in has only been tested with a stubbed API.

## Acceptance criteria
"Re-run" means I ran the tests myself. "Build" means I rely on the evidence in build.md.

1. Blocks and KPIs by exact key sets, and 401: met. Re-run, and I read `build_dashboard`: a block without its permission is neither queried nor set.
2. 14 Bogotá days, quantities, voided and annulled plates: met. Re-run, and I read the query.
3. *Caja de hoy* equals `GET /api/cash-summary`: met. Re-run. It calls `build_cash_summary`, whose rules did not change, and the order count uses the same exclusions.
4. Overdue rules: met. Re-run.
5. Low stock at 49 and not at 50, negative stock as is: met. Re-run.
6. Activity order, limit, sources, actors and UTC offset: met. Re-run.
7. Constant number of queries, at most 20: met. Re-run, with 1 and 50 orders.
8. No SQL or repository import in `app/dashboard`, and nothing else imports it except `app/web/app.py`: met. I ran both searches.
9. Landing and blocks per user in Playwright: met with a stubbed API. Build.
10. Status and overdue links, and *Limpiar filtros*: met. Playwright from the build; the unit tests re-run.
11. Table of 14 days, chart by keyboard, axe, no sideways scroll: met. Build.
12. Failed first load, a block that throws, failed refresh: met. Re-run.
13. "Sin permisos" and "Ir a Punto de venta", with no request: met. Re-run.
14. *Inicio* first in the sidebar and in the palette, plain and router links: met. Re-run.
15. Plurals, greeting hours, long date, relative time: met. Re-run.
16. Contract and generated client: met. `test_openapi.py` re-run; `gen:api:check` from the build.
17. Lint, typecheck, tests and build, with no new dependency: met. Build and CI; I confirmed the package files are unchanged.
18. Docs: met. I read the changes to `FRONTEND.md`, `MIGRATION_PLAN.md`, `WEB.md` and `ARCHITECTURE.md`.
19. PR description with the review checklist and improvements: met. I read it.

The change stays inside intake's Scope. It has no migration, environment variable or Docker change. The only edit to an nginx file is a comment in `shell.conf`.

## For the human
Recommendation: don't merge yet. Do these checks first; if they look right, it can be merged.

**Check on the full stack**
1. Sign in without `next` as an admin and as a production user. Both should land on *Inicio*. The production user should not see *Caja de hoy*, *Cuadre de hoy* or *Láminas*. With the seeded role, they do see the plates chart and order activity, because that role has `records.view`.
2. Compare *Caja de hoy* with `/cash-summary` for today.
3. Look at `/` once at phone width. The KPI tile spacing changed in round 2 and no new screenshots of the page were taken.

**Decide**
1. Is 50 the right low-stock threshold for each lámina category? It is `LOW_STOCK_THRESHOLDS` in `app/inventory/service.py`. Check it against the current inventory: a category with negative stock because its Alistamientos were not recorded will show in red, and in *Requiere atención*, until they are.
2. Keep the tooltip "23 placas · 26/11", as the issue words it, or use "23 placas, 26/11"? `.ux-profile.md` bans the middle dot. It is one line in `platesDayText()` plus its tests.

**Merge order**
- #255 and #257 are still open and move `/records` and `/declaraciones`. Whichever merges after this one must update the links in `app/dashboard/service.py`, and the other way round.
- `main` has moved since the gate ran (#259, customer pedidos). GitHub reports no conflicts, but the full suite has not run on the two together.

**Files to look at**
- `app/dashboard/service.py`: which permission opens each block.
- `app/dashboard/api.py` and `app/shared/auth.py`: the route accepts any signed-in user.
- `app/orders/repository/plates.py`: `cash_summary_order_count`.
- `app/inventory/service.py`: the threshold.
- `frontend/src/features/dashboard/blocks.ts` and `frontend/src/features/shell/nav.ts`: what each user sees and where they land.
