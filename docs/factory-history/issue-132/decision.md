ESCALATE

## Summary
- Issue #132: replaces the Flask `/precios` editor with `GET`/`PUT /api/plate-type-prices` and a Next `/prices` screen with inline editing and an Undo toast.
- Adds `deploy/nginx/routes/prices.conf`, which sends `/prices` to Next and 301-redirects `/precios`. It also deletes the Jinja route, its template and its tests.
- Round 2 gate PASS (1,998 tests). All four reviews PASS. The round 1 UI findings about the phone layout were fixed in round 2.
- The work is solid and meets the spec. A person has to check it first because it touches prices, route permissions and the nginx routing config.

## Why
Every acceptance criterion is met with convincing evidence, and the change stays inside intake's Scope. The project rules still require a person to check it first: it changes how prices (tariffs) are edited, it adds an endpoint that gives a new role read access, and it changes the production nginx routing config, which is hosting config that deploys on merge. These are review items, not defects.

## Acceptance criteria
1. GET as admin: 7 items in PLATE_TYPES order, null when no price: met (`tests/api/test_pricing_api.py` TestList, gate passed).
2. Point of sale 200, production 403, no token 401: met (tests named in build.md; `READ_PERMISSIONS` on the GET).
3. PUT CARRO PARTICULAR 95000 as admin: 200, updated_by recorded, later GET shows it: met (TestUpdate::test_sets_the_price).
4. 0, blank, null and "abc" give 400 invalid_fields with the exact messages: met. I spot-checked `parse_unit_price` in `app/pricing/service.py`: it returns the three Flask messages and also rejects bool, float and numeric strings, and anything over 9,999,999,999.
5. PUT as production 403, without X-Requested-With 403, unknown type 404: met (tests; I read the `PlateTypeNotFoundError` path in `api.py`).
6. openapi.json has both operations, and test_openapi and gen:api:check pass: met.
7. The 3 files are deleted and no `/precios` is left in app, tests or frontend/src: met. I re-ran the grep myself: no matches.
8. prices.conf has proxy_pass $front for `= /prices`, a 301 with absolute_redirect off for `= /precios`, and no proxy_set_header: met. I read the file myself; nginx -t and test_nginx_conf pass.
9. nav.ts has /prices with legacy false, and navigation.py has "/prices": met (I read the diff myself; Vitest passed).
10. Playwright: inline edit, Enter, Undo restores the old price, axe clean in light and dark: met (4 passed per build.md).
11. Chips, "Sin tarifa", Esc with no request, field error for 0, no Undo when there was no previous price: met (e2e and Vitest).
12. Without pricing.manage the screen shows "Sin permiso para esta pantalla" and the sidebar hides Precios: met (Vitest).
13. lint (with the boundaries rule), typecheck and build pass, and retry.ts is in src/lib/api: met.
14. The docs are updated (WEB.md "Pricing endpoints", FRONTEND.md "Prices", MIGRATION_PLAN, nginx routes README): met.
15. The PR has the Review checklist and the improvements section: met per build.md (not re-read on GitHub).

## For the human
Recommendation: don't merge yet

The build is clean: the gate passed, all four reviews passed, and I found no defects. Under this project's rules, a person has to check these before merging:

1. **Prices.** This change replaces how suggested prices per plate type are edited. Check that the PUT validation matches what staff expect. It now accepts only a JSON integer from 1 to 9,999,999,999, and a stored decimal price is shown rounded half up to whole pesos. Check also that `current_prices` and the way orders snapshot prices are unchanged. Files: `app/pricing/service.py`, `app/pricing/api.py`.
2. **Route permissions.** `GET /api/plate-type-prices` now also lets `orders.capture` (point of sale) read prices. The old page was admin-only. The issue asked for this, and the security review judged it low-risk, but please confirm it. Writes still need `pricing.manage`. Files: `app/pricing/api.py` (`READ_PERMISSIONS`), `app/web/navigation.py`, `frontend/src/features/shell/nav.ts`.
3. **Hosting config.** The new `deploy/nginx/routes/prices.conf` goes live on merge: `/prices` goes to Next and `/precios` gets a 301. Once the Flask route is gone, `/prices` depends on the Next container serving it in production. Check it once on the local stack (:8090) or on staging, including the redirect behind the edge proxy. Nobody tested the redirect end to end. It was only checked with `nginx -t` and a config test.
4. **Small follow-ups (not blocking).** `CLAUDE.md` still lists `app/pricing/` as holding `routes.py` (builders don't edit CLAUDE.md). The `permission_required` docstring in `app/shared/auth.py` still says each route takes one permission code. Nobody has checked the phone layout on the live page, only in Storybook and Playwright with a stubbed API.

No migration, environment variable, docker-compose, Dockerfile, CI or new dependency changes.
