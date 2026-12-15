ESCALATE

## Summary
- Builds the Next.js `/cash-summary` report (presets in the URL, KPI cards in COP, the missing-price notice and its popover, per-day tables, Descargar PDF through the API client) on top of the unchanged `/api/cash-summary`.
- Retires the Jinja `/cuadre` page, its blueprint and its tests. Adds `deploy/nginx/routes/cash-summary.conf`, which sends `/cash-summary` to Next and 301s `/cuadre` and `/cuadre/pdf`. Flips the shell nav, the palette, the Flask nav and the landing.
- Round 2: the gate passed (2438 tests) and the code, UI and UX reviews all say PASS. Round 2 fixed the round-1 UI findings: the phone tables and the half-empty KPI row.
- Escalated because the change alters nginx routing that deploys to production, and it replaces the cuadre (cash-reconciliation) screen and its route permission check.
- One acceptance criterion holds only in part: the seeded `point_of_sale` user still lands on `/ingest`.

## Why
The work is clean and well tested. Nothing changed in the API, `service.py`, `schemas.py`, `openapi.json` or the generated client, and every final-round check passed. The project rules still need a person to check it: it changes hosting config (nginx routes that go live on merge), it removes a permission-protected Flask route in favour of a client gate plus the API check, and it replaces the screen that shows the cuadre totals. AC 5 is also not met as written, so APPROVE is not possible either way.

## Acceptance criteria
1. Playwright: Ayer updates the URL and the totals, and the PDF downloads as `cuadre_<from>_<to>.pdf`. Met, per build.md (9 e2e tests pass). I did not re-run it.
2. Singular notice and axe clean in light and dark. Met, per build.md (same e2e run).
3. Vitest covers the notices, popover links, 400 banner and empty range. Met, per build.md (12 tests).
4. Jinja template and `routes.py` gone, and the grep finds nothing. Met. I spot-checked it: both files are absent and the grep over `app tests` prints nothing.
5. `/cuadre` and `/cuadre/pdf` return 404, the admin nav links `/cash-summary`, and `landing_url` for `point_of_sale` is `/cash-summary`. Partly met. The 404 and nav tests exist (`TestCashSummaryScreenIsNext`). The seeded `point_of_sale` role also has `orders.capture`, so it lands on `/ingest`, as it did before. The test asserts the landing only for permission sets without `orders.capture`. The builder's reasoning holds, but the criterion as written is not met.
6. nginx conf has exactly the three locations, and a test asserts them. Met. I read `deploy/nginx/routes/cash-summary.conf`: `= /cash-summary` goes to `$front`, and `= /cuadre` and `= /cuadre/pdf` 301 with `from=$arg_desde&to=$arg_hasta`.
7. nav.ts and the palette point at `/cash-summary` with `legacy: false`, and no `"/cuadre"` is left in the front end. Met. I ran the grep and it finds nothing.
8. Running-app checks (Hoy pressed, tooltip, 400 banner, no sideways scroll at 375 px). Met, per build.md, but only on `next dev` with a stubbed API, not the full nginx stack.
9. No change to `service.py`, `schemas.py`, `openapi.json` or `schema.d.ts`. Met. I checked it: `git diff --stat` on those paths is empty.
10. Storybook stories exist and `storybook:a11y` passes. Met in part: the builder ran a filtered a11y run (72 passed) and left the full run to checks.
11. The docs no longer describe `/cuadre` as live, and FRONTEND.md has the new section. Met, per build.md and the diff, with one gap: the `service.py` docstring still says "behind `/cuadre`", because AC 9 forbids touching that file.
12. The PR description has the review checklist, the parity list and the improvements. Met, per build.md. I did not open the PR body.

## For the human
Recommendation: don't merge yet

Reasons:
- **Hosting config changes on merge.** `deploy/nginx/routes/cash-summary.conf` reroutes `/cash-summary` and 301s `/cuadre` and `/cuadre/pdf` in production. Check that nginx on the VPS picks up the new route file and reloads; your memory notes a reload gotcha with the edge proxy. Once deployed, check that an old bookmark `/cuadre?desde=...&hasta=...` lands on the right range and `/cuadre/pdf` downloads the PDF.
- **Cuadre totals screen and route permission.** The Flask `@permission_required("cash_summary.view")` page is gone. Access is now `usePermission` in `cash-summary-screen.tsx`, enforced again by the API. Run the new screen against a real range on your local stack (the prod DB copy) and compare its Total, per-method cards and day subtotals with the PDF, or with the old `/cuadre` on `main`. Also check that a user without `cash_summary.view` sees "Sin permiso para esta pantalla" and gets 403 from `/api/cash-summary`.
- **AC 5, landing:** the seeded `point_of_sale` user still lands on `/ingest`, not `/cash-summary`. Decide whether that is what you want (it is unchanged from today).
- Optional follow-ups the reviewers noted:
  - fix the `service.py` docstring ("behind `/cuadre`");
  - dim the old report while a new range loads;
  - show the plate type in the missing-price list (needs an API change);
  - Cantidad is hidden below 640 px.

Files to look at:
- `deploy/nginx/routes/cash-summary.conf`, `tests/test_nginx_conf.py`
- `frontend/src/features/cash-summary/components/cash-summary-screen.tsx`, `cash-summary-view.tsx`, `kpi-strip.tsx`, `day-table.tsx`, `missing-price-notice.tsx`
- `frontend/src/features/cash-summary/api/use-download-cash-summary-pdf.ts`
- `app/web/navigation.py`, `app/web/app.py`, `tests/web/test_permissions.py`
- `frontend/src/features/shell/nav.ts`, `frontend/src/features/shell/components/command-palette.tsx`
