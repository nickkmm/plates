ESCALATE

## Summary
- Round 2 did what feedback 1 asked. The branch merged `origin/main` (#266, the duplicates review), kept both changes, and moved the Flask tests off `/review` and `/ingest`.
- At commit 3fa8de9 the gate is `GATE: PASS` (2664 pytest passed), all four round-2 reviews are `VERDICT: PASS`, and all 16 acceptance criteria have evidence.
- `main` has moved again. #268 merged (it retires the Jinja `/declaracion` for Next), and a trial merge of HEAD with `origin/main` (4b0a661) now conflicts in 6 files.
- It needs a person's check in any case. It adds a production nginx route (`deploy/nginx/routes/pos.conf`), changes the after-login landing and the Flask menu, and retires the screen staff use to register every order.

## Why
Spec, build, gate and reviews are solid, and the change stays inside intake's Scope: no migration, no env var, no new dependency, no workflow or Docker change. But the PR cannot merge cleanly into current `main`, which conflicts with #268 in 6 files. It also changes deploy routing (nginx) and the login landing and menu permissions, and in this project those always need a person.

## Acceptance criteria
1. Drafts API notices `{field, message}`, no "—"/"(s)", `customer_id` known/unknown/declaration: met (`tests/api/test_order_drafts_api.py`, gate green).
2. 409 `declaration_unusable` with `attended_order`, and null for a rejected declaration, with nothing saved: met (`tests/api/test_orders_create_api.py`, gate green).
3. Dropping the pedido fills the form and shows the banner, and the save sends those values: met per e2e `orders-new.spec.ts` (API stubbed; pytest covers the real parsing).
4. Ask before replacing typed data, cancel keeps it: met per e2e.
5. `invalid_file` and an aborted request keep the data, and a retry works: met per e2e.
6. Notice under its field; blank plate type refused with "Elige el tipo de placa.": met per e2e and vitest.
7. `/ingest?declaration_id=3` prefills, no plate warning, sends `declaration_id: 3`: met per e2e.
8. The link survives a reload and is cleared by a save, a discard or a file: met per e2e.
9. Attended declaration on opening and on save, link to `/orders?order=<id>`, `abc` not found: met per e2e.
10. axe in light and dark, no sideways scroll at 375 px: met per e2e. No reviewer saw the signed-in screen.
11. `pos.conf` locations checked exactly: met. I spot-checked the file: `= /orders/new` goes to `$front`, `/ingest` answers a relative 301 that keeps `$args`, and `/ingest/pdf` answers a relative 301.
12. Shell nav and *Crear pedido* tests: met per vitest (607/608, with one load flake in `boundaries.test.ts` that passes alone) and e2e (62 passed).
13. A `point_of_sale` user lands on `/orders/new`: met (`tests/web/test_roles.py`, gate green).
14. Ingest files gone, no live `/ingest` link: met. I re-ran both commands at HEAD: `git ls-files | grep ...` prints nothing, and `git grep -n '/ingest' -- app frontend/src` prints nothing.
15. Deleted test classes mapped, plus the three PR texts: met (build.md).
16. 'not routed yet' and the WEB.md docs: met per build.md (it only matches the public declaration form).

## For the human
Recommendation: don't merge yet

1. **Merge current `main` again and rerun the gate.** Since round 2, `main` merged #268 (the Next.js public declaration form, which retires the Jinja `/declaracion`). `git merge-tree HEAD origin/main` now conflicts in:
   - `app/web/app.py` (both sides unregister a blueprint: keep both removals)
   - `docs/WEB.md` and `frontend/README.md`
   - `tests/web/test_csrf.py` (#268 removed the public-form CSRF tests, and this branch moved samples off `/ingest`)
   - `tests/web/test_ingest_pdf.py` (deleted here, modified on main): keep it deleted
   - `tests/web/test_public_declaration.py` (deleted on main, modified here): keep it deleted

   Also check that `CLAUDE.md` (which auto-merges) no longer says the public form is "not routed yet" alongside this PR's point-of-sale text. Feedback round 2 can do this, the same way it did for #266.
2. **Once it is merged and green, check these by hand:**
   - `deploy/nginx/routes/pos.conf` and `frontend/next.config.ts`. This is new production routing, and every push to `main` deploys.
   - `app/web/navigation.py`: the after-login landing and the Flask menu now go to `/orders/new` for `orders.capture`.
   - `tests/web/test_permissions.py` and `test_login.py`: the role-change test now uses a custom inventory-only role, because every remaining Flask page needs `records.view`.
   - `app/orders/drafts.py`: the declaration draft now matches the declarant's name to a stored customer by canonical name. The security review judged this acceptable.
   - Open `/orders/new` signed in, in light and dark, at 1280x800 and 375 px. No reviewer saw the signed-in form. Check the *Cargar pedido* block, the blue banner, and the contrast of the warning-tone notices (about 4.6:1 in light mode). Also check that N.º de pedido shows without scrolling.
3. **Merge outside point-of-sale hours.** An `/ingest` tab left open during the deploy loses its unsaved order.
