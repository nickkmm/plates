ESCALATE

## Summary
- PR #267 makes the Next.js `/orders/new` fill itself from a pedido file or `?declaration_id=N`, routes it through nginx (`pos.conf`), redirects `/ingest` and `/ingest/pdf`, and deletes the Jinja capture screens and their tests.
- At commit c66fcc1 every gate passes: checks.sh is green (2672 pytest), the four reviews are PASS, and all 16 acceptance criteria have evidence.
- The branch is behind `origin/main` (base 7277070, main e4c4c02). In the meantime main merged #266, which retires the Jinja `/review`. A trial merge gives 18 conflicting files.
- This branch moved the login, CSRF, permission and role tests onto `/review` as their sample page, and `/review` no longer exists on main. Those tests need rework after a rebase.
- Escalated because the change edits deploy config (a new nginx route file), changes the after-login landing and the nav permissions, and retires the screen staff use for every order.

## Why
Spec, build and reviews are solid, and the change stays inside intake's Scope: no migration, no new dependency, no env var. But the PR cannot be merged as it is. It conflicts with main in 18 files, and its moved Flask tests point at a route main already deleted. It also adds `deploy/nginx/routes/pos.conf` and changes the login landing and the Flask menu, and both need a person's check whatever happens.

## Acceptance criteria
1. Drafts API notices `{field, message}`, no "—"/"(s)", `customer_id`: met (tests/api/test_order_drafts_api.py, gate green).
2. 409 `declaration_unusable` with `attended_order`: met. I spot-checked `app/orders/api.py` (it now returns `declaration_unusable(exc.message, exc.attended_order)`, listed in the `oneOf`) and `service._link_declaration` (the race path now includes the attending order).
3. Dropping a pedido fills the form and shows the banner: met per the build's e2e (orders-new.spec.ts, 21 passed, API stubbed).
4. Ask before replacing typed data: met per the e2e.
5. `invalid_file` and aborted request keep the data: met per the e2e.
6. Notice under its field; blank plate type refused with "Elige el tipo de placa.": met per e2e and vitest.
7. `/ingest?declaration_id=3` prefills and sends `declaration_id: 3`: met per the e2e.
8. Declaration link survives a reload and clears after save, discard or file: met per the e2e.
9. Attended declaration on opening and on save; `abc` not found: met per the e2e.
10. axe light/dark, no sideways scroll at 375 px: met per the e2e. The UI reviewer could not see the signed-in screen.
11. `pos.conf` locations checked: met. I spot-checked the file: `= /orders/new` goes to `$front`, and `/ingest` (query kept) and `/ingest/pdf` answer a relative 301.
12. Shell nav and *Crear pedido* tests: met per vitest (577 passed).
13. `point_of_sale` lands on `/orders/new`: met (tests/web/test_roles.py, test_login.py).
14. Ingest files gone, no live `/ingest` link: met. I re-ran both commands and they print nothing.
15. Deleted test classes mapped, plus the PR texts: met (build.md).
16. 'not routed yet' and the WEB.md docs: met. The only match left is the public declaration form.

## For the human
Recommendation: don't merge yet

Rebase `factory/070-prefill-the-point-of` onto current `main` first and rerun the gate. Today, trying to merge it against main gives:
- 18 conflicting files, including the deleted `app/web/templates/ingest.html` and `tests/web/test_ingest.py` (both modified on main by #266), `frontend/src/features/shell/nav.ts`, `sidebar-nav.tsx`, `shell/index.ts`, `frontend/test/shell-nav.test.ts` (main already added "most specific menu entry" active-matching; this branch adds its own `activeHref`, so keep one), `tests/test_nginx_conf.py`, `deploy/nginx/routes/README.md`, `README.md`, `docs/WEB.md`, `docs/DOMAINS.md`, `docs/ARCHITECTURE.md`, `app/orders/__init__.py` and `app/orders/routes/__init__.py`.
- `tests/web/test_login.py`, `test_csrf.py`, `test_permissions.py`, `test_roles.py`, `test_token_flow.py` and `tests/web/_helpers.py` now use `/review` as their sample Flask page. Main removed `/review` from Flask (it is now `/orders/duplicates` in Next), so these must move to a page that still exists (for example `/records/search-pdf`) without losing what they check.

Once it is rebased and green, check these by hand before merging:
- `deploy/nginx/routes/pos.conf` (new production routing; every push to main deploys) and `frontend/next.config.ts`.
- `app/web/navigation.py`: the after-login landing and the Flask menu now go to `/orders/new` for `orders.capture`.
- Open `/orders/new` signed in, in light and dark, at 1280x800 and 375 px. No reviewer saw the signed-in form: check the *Cargar pedido* block, the blue banner, the warning-tone notice contrast, and that N.º de pedido shows without scrolling.
- `app/orders/drafts.py`: the draft now matches the declarant's name to a stored customer by canonical name (security note, judged acceptable).
- Merge outside point-of-sale hours: an `/ingest` tab open during the deploy loses its unsaved order.
