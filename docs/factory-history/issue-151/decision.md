ESCALATE

## Summary
- Round 3 did what feedback 2 asked. The branch merged `origin/main` (#268, the Next.js public declaration form), kept both changes, and moved #268's upload-size test to `/records/search-pdf`.
- At commit e23425d the gate is `GATE: PASS` (2585 pytest passed), and all four round-3 reviews are `VERDICT: PASS` with no real problem in their Notes. All 16 acceptance criteria have evidence.
- The branch is up to date: `origin/main` (4b0a661) has no commits that HEAD lacks, and `git merge-tree` merges cleanly.
- A person still has to check it before merging. It adds a production nginx route (`deploy/nginx/routes/pos.conf`), changes the after-login landing and the Flask menu, and retires the screen staff use to register every order.

## Why
The spec, build, gate and reviews are solid, and the change stays inside intake's Scope. It adds no migration, env var or dependency, and changes no workflow, `docker-compose.yml` or `web.Dockerfile`. But it changes production routing (nginx and `next.config.ts`) and the login landing and menu permissions (`app/web/navigation.py`). In this project those always need a person's check before merging. No reviewer has seen the signed-in screen.

## Acceptance criteria
1. Drafts API notices are `{field, message}`, with no "—" or "(s)", and `customer_id` is set for a known customer, an unknown one and a declaration: met (`tests/api/test_order_drafts_api.py`, gate green).
2. A save with an attended declaration answers 409 with `attended_order`, a rejected one answers with null, and nothing is saved: met (`tests/api/test_orders_create_api.py`, gate green).
3. Dropping the pedido fills the form and shows the banner, and the save sends those values: met per e2e `orders-new.spec.ts`. The API is stubbed there; pytest covers the real parsing.
4. The screen asks before replacing typed data, and cancelling keeps it: met per e2e.
5. `invalid_file` and an aborted request keep the data, and a retry works: met per e2e.
6. A notice shows under its field, and a blank plate type is refused with "Elige el tipo de placa.": met per e2e and vitest.
7. `/ingest?declaration_id=3` prefills, shows no plate warning and sends `declaration_id: 3`: met per e2e.
8. The declaration link survives a reload and is cleared by a save, a discard or a file: met per e2e.
9. An attended declaration is shown on opening and on saving, with a link to `/orders?order=<id>`, and `abc` shows the not-found message: met per e2e.
10. axe passes in light and dark, and there is no sideways scroll at 375 px: met per e2e. No reviewer saw the signed-in screen.
11. The test checks the three `pos.conf` locations exactly: met. I spot-checked the file at HEAD: `= /orders/new` goes to `$front`, and `/ingest` (keeping `$args`) and `/ingest/pdf` answer a relative 301 with `absolute_redirect off`.
12. The shell nav and *Crear pedido* tests pass: met per vitest (628 passed) and e2e (38 + 30 passed in round 3).
13. A `point_of_sale` user lands on `/orders/new`: met (`tests/web/test_roles.py`, gate green).
14. The ingest files are gone and no live `/ingest` link is left: met. I re-ran both commands at HEAD and both print nothing.
15. The deleted test classes are mapped, and build.md has the three PR texts: met (build.md).
16. 'not routed yet' and the WEB.md docs: met. I re-ran `git grep 'not routed yet' -- CLAUDE.md docs/FRONTEND.md` and it prints nothing.

## For the human
Recommendation: don't merge yet

These rules say a person must check the change first:
- It changes deploy routing (`deploy/nginx/routes/pos.conf`).
- It changes the after-login landing and the menu permissions (`app/web/navigation.py`).

Otherwise the PR is clean, green and conflict-free with current `main`. Merge it once you have checked these:

1. `deploy/nginx/routes/pos.conf` and `frontend/next.config.ts`. This is new production routing: `/orders/new` goes to Next, and `/ingest` and `/ingest/pdf` answer a 301. In `next.config.ts`, check that #268's `/declaracion` rewrite and headers are still there next to the new redirects.
2. `app/web/navigation.py` and `app/web/app.py`. The after-login landing and the Flask menu now go to `/orders/new` for `orders.capture`, and neither `ingest_bp` nor `public_declaration_bp` is registered any more.
3. `tests/web/test_permissions.py` and `tests/web/test_login.py`. The role-change test now uses a custom inventory-only role, because every remaining Flask page needs `records.view`.
4. `app/orders/drafts.py`. A declaration draft now matches the declarant's name to a stored customer by canonical name. The security review judged this acceptable.
5. Open `/orders/new` signed in, in light and dark, at 1280x800 and 375 px, on the local stack. Check:
   - the *Cargar pedido* block and the blue banner;
   - the contrast of the warning-tone notices (about 4.6:1 in light);
   - that N.º de pedido shows without scrolling.
6. Merge outside point-of-sale hours. An `/ingest` tab left open during the deploy loses its unsaved order.
