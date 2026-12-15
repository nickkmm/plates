ESCALATE

## Summary
- The `/orders` list in Next (filters in the URL, export, read-only panel, Ctrl+K source) is built, and the Jinja records list is gone. Edit, delete and search by file stay on Flask as small bridges.
- The round 2 gate and all four reviews pass on commit 177c198. Round 1 failed only because Postgres was not reachable.
- The PR cannot merge: it conflicts with `main` in 8 files, and nothing has been tested on the combined code.
- One small bug is confirmed: the new *Buscar por archivo* page says "El archivo no tiene placas para verificar." before any file is uploaded.
- Recommendation: don't merge yet. Both fixes look small.

## Why
The work matches the spec and stays inside intake's Scope. However, GitHub reports the PR as `CONFLICTING`, so the passing checks don't cover what would be deployed. A reviewer's Note also describes a real, visible bug, which fails the "no Note describes a real problem" check.

## Acceptance criteria
"Checked" means I ran it or read the code myself. "build.md" means I rely on the builder's recorded run. I did not rerun Playwright or the database tests.

1. Filters live in the URL: met. Playwright pass per build.md; I read the test, and it checks the URL, the API request and the reload.
2. Export with the same filters: met. Playwright pass per build.md. The test runs without the real API, so it proves the request URL and the link's file name, not a real workbook.
3. Old detail URL opens the panel: met. Playwright pass per build.md; redirects checked in `next.config.ts` and `orders.conf`.
4. Ctrl+K finds an order: met. Playwright pass per build.md; the command source's Vitest tests pass (I ran them).
5. axe, light and dark: met, per build.md.
6. Panel contents: met. I ran the orders and shell nav Vitest files: 27 passed.
7. No permission: met. Playwright pass per build.md.
8. nginx file: met. I read it and ran `tests/test_nginx_conf.py`: 15 passed.
9. Removed pages: met. Both templates are gone and the search for old references in `app` finds nothing.
10. Edit page: met. Route, back links, delete form and redirects read in the code; its tests are in the passing gate.
11. Search by file: met as written (form, existing cases and result links), but the empty form shows the wrong message described below.
12. Re-pointed links: met on this branch. `main` has since replaced `cash_summary.html` with a Next screen, so this part must be redone in the merge.
13. Shell nav: met. Checked in `nav.ts`.
14. Redirects in Next: met. Checked in `next.config.ts`.
15. No API change: met. `openapi.json` and `schema.d.ts` are not in the diff.
16. Docs: met. I searched the seven files for `/records`; none still describes it as the list.
17. PR body: met. It has the 6-point checklist, the improvements and the parity list.

## For the human
Recommendation: don't merge yet

**Fix before merging**

1. **Merge `main` into the branch and rerun the checks.** The conflicts are in `CLAUDE.md`, `README.md`, `docs/WEB.md`, `frontend/test/shell-nav.test.ts`, `tests/web/test_login.py`, `tests/web/test_permissions.py`, `app/web/templates/cash_summary.html` and `tests/web/test_cash_summary.py`.
   - `main` deleted the last two, so keep them deleted.
   - In the login and permission tests, keep the assertions from both sides.
   - Rerun the Python suite, the front-end checks and Playwright. The PR currently has no CI checks reported.
2. **Fix the wrong message on *Buscar por archivo*.** `records_search_pdf.html` tests `pdf_results is not none`, but the empty form and the upload-error paths in `app/orders/routes/records.py` never pass `pdf_results`. I rendered the template both ways: the message appears when the value is missing and disappears with `pdf_results=None`. The old page already did this after upload errors; showing it on first open is new. Pass `pdf_results=None` and add a test for it.

**Update during the merge**

These old links should still work through redirects, but they are out of date:
- `frontend/src/features/cash-summary/components/missing-price-notice.tsx` on `main` links to `/records/<id>`. Point it to `/orders?order=<id>` and update its tests.
- `frontend/src/features/orders/components/order-timeline.tsx` links to `/produccion/<id>`. `main` retired that page and redirects it to `/production?order=<id>`.

**Check yourself before merging**

- **Routing and access.** Merging deploys to production and moves a live route. Review `deploy/nginx/routes/orders.conf`, `app/web/navigation.py` and `app/orders/routes/records.py`. The permission checks are kept: `records.view` to open the edit page, `orders.capture` to save and `records.delete` to delete.
- **The real flow.** The Playwright tests use a stubbed API. On the local stack, open an order, edit and save it, delete a test order, export with filters, and open an old `/records/<id>` link.
- **Phone and desktop layout.** The UI reviewer took no screenshots. The builder reports clean ones at 375 and 1280 px in light and dark; look at `/orders` with the panel open.

**Your call, not blocking**

- *Editar pedido* appears for anyone with `records.view`, as the spec assumed. Users without `orders.capture` land on a read-only page, so you may prefer to hide the link or rename it for them.
- The list shows only the 50 newest matching orders, with a line saying so and no pagination.
