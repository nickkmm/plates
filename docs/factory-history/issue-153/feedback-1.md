# Feedback 1

From @nickkmm after the job escalated.

The factory session told the user (nickkmm) that PR #255 is not ready because it conflicts with `main` and *Buscar por archivo* shows an error message before anything is uploaded, and asked: "¿quieres que mande el #255 y el #257 a otra ronda para corregir lo de la tabla?". The user answered: "si".

What this round covers (from decision.md, "For the human"):
1. Merge origin/main into the branch and resolve the conflicts. Since the decision was written, #256, #258, #259, #260, #261 and #262 were merged too, so there are more conflicts than it lists:
   - #261 created frontend/src/features/orders/ (point of sale). Keep both features in one folder, with one set of query keys.
   - #258 moved the /records edit and delete rules into app/orders/service.py; #262 changed the search-pdf route to use app/orders/drafts.py.
   - main deleted cash_summary.html and tests/web/test_cash_summary.py: keep them deleted.
2. Fix the wrong message on *Buscar por archivo* (`pdf_results` is not passed on the empty form and the upload errors), with a test.
3. Update the links decision.md lists (missing-price-notice.tsx and order-timeline.tsx), and the /records links of *Inicio* (app/dashboard/service.py, its tests and story fixtures).
4. Rerun all the checks, Playwright included.

PR #257 (declarations review) is also close to merging and touches nav.ts, shell-nav.test.ts and the docs.
