ESCALATE

## Summary
- Issue #131 (phase-4 pilot): `/customers` is now a Next screen with a searchable, type-filtered table and a side panel where you edit a customer and see their ownership cards. It uses the existing `/api/customers` API, which this PR does not change.
- The Flask customer routes, templates and web tests are deleted. The Jinja links now point to `/customers` or `/customers?customer=<id>`. Next sends `/customers/<id>` to the new URL with a permanent redirect.
- A new nginx route file, `deploy/nginx/routes/customers.conf`, sends `/customers` traffic in production to Next. That is a hosting change, and it moves where the screen's access check happens.
- Round 1 passed: `GATE: PASS` (1966 pytest tests) and all four reviews are `VERDICT: PASS`. The builder reports that lint, typecheck, Vitest, build, Playwright (5 tests) and Storybook a11y (62 tests) all passed.
- Recommendation: don't merge yet. You need to check the hosting change and the move of the access check, and the screen has not yet been looked at in a real browser.

## Why
The code meets every acceptance criterion in the spec and stays inside intake's Scope. However, it changes hosting config: the nginx route file, which the deploy picks up through `include /etc/nginx/routes/*.conf`. It also changes how route permissions work. The `customers.manage` check moves from a Flask decorator to a client-side `usePermission` gate in Next, and the API still enforces the permission. In this project, both of those mean a person checks the change before it merges. The UI review also says a live screenshot pass at 375 and 1280 px, in light and dark mode, is "still owed before merge".

## Acceptance criteria
1. Playwright: search, edit the phone, toast, the phone kept after reload: met. build.md and the PR report `e2e/customers.spec.ts` with 5 passed. I did not run it again.
2. `/customers/12` lands on `?customer=12` with the panel open, and the redirect has `permanent: true`: met. I checked `frontend/next.config.ts`: the redirect only matches digits and has `permanent: true`.
3. A 409 shows under Nombre, and axe passes in light and dark: met, according to the same Playwright spec (reported).
4. The two templates and `routes.py` are gone, the grep is empty, and Flask answers 404: met. I checked it myself: `grep -rnE "customers\.customer|url_for\('customers" app` returns nothing in the worktree, and `test_flask_answers_404_to_the_old_customers_pages` checks GET and POST.
5. `landing_url({"customers.manage"}) == "/customers"`, and the declaration links go to `?customer=<id>`: met. I checked `tests/web/test_permissions.py` and the `declaration_detail.html` diff: both links are still shown only to admins.
6. `customers.conf` has both locations with only `proxy_pass $front;`, and the README lists it: met. I checked the file.
7. Customers is `legacy: false` in `nav.ts`: met. I checked the diff, and `shell-nav.test.ts` is updated.
8. The feature folder and the route files (`page.tsx`, `loading.tsx`, `error.tsx`): met. They appear in the diff stat.
9. PATCH sends only the changed fields, invalidates only the lists and writes the response into the detail: met. I checked `use-update-customer.ts`: it calls `setQueryData(detail)` and invalidates `lists()` only. The Vitest test is reported to pass.
10. A type change disables and clears the excluded fields: met, according to the Vitest test (reported).
11. A 400 `invalid_fields` error shows under Tipo de cliente: met, according to the Vitest test (reported).
12. An unknown id shows "No encontramos este cliente" in the panel, not the error boundary: met. I checked `customer-panel.tsx`: a 404 renders the EmptyState with "Cerrar". The Vitest test is reported to pass.
13. Every new component has stories, and storybook:a11y passes: met, as reported (62 passed).
14. FRONTEND.md, WEB.md and CLAUDE.md are updated: met. The diff covers those files plus ARCHITECTURE.md, DOMAINS.md and MIGRATION_PLAN.md.
15. The PR body has the "Review checklist" (6 points), "Parity decisions", "Improvements" and "Pilot report": met. I read the body of PR #227.

## For the human
Recommendation: don't merge yet.

These are the checks I need from you before merging:

1. **Hosting and routing (the nginx route file).** After this merges, production nginx sends `/customers` and `/customers/*` to the Next container, and Flask answers 404 on those paths. The deploy and the Next image must go out together: if nginx picks up `customers.conf` before the new frontend image is running, the screen breaks. Confirm that `.github/workflows/deploy.yml` recreates the proxy and rebuilds the front end in the same deploy.
   - Files: `deploy/nginx/routes/customers.conf`, `deploy/nginx/routes/README.md`, `frontend/next.config.ts`.
2. **Route permissions.** The Flask `customers.manage` check on the page is gone. Now the client-side gate in `frontend/src/features/customers/components/customers-screen.tsx` decides what the screen shows, and `/api/customers` still enforces the permission (reads also accept `orders.capture`, writes need `customers.manage`). Check these three things:
   - a point-of-sale user who opens `/customers` directly sees the no-permission message and no data;
   - a signed-out visitor is sent to login;
   - the new literal-path nav entry in `app/web/navigation.py` (`nav_url()`) still hides "Clientes" from users without `customers.manage`.
3. **A live look at the screen.** The UI and UX reviewers could not run a browser. Open `/customers` locally against a copy of the production data (`factory/bin/local-env`), at 375 and 1280 px, in light and dark mode. Look for:
   - whether the ownership-cards table (`frontend/src/features/customers/components/ownership-cards.tsx`) scrolls sideways inside the panel on a phone, since the UX profile bans nested scrollbars;
   - whether the "Cancelar" and "Guardar cambios" footer buttons stay on one line;
   - how long names wrap in the table.
4. **Minor points (fine to leave as follow-ups):**
   - The builder recorded no 21st design references because the MCP tools were not available, although the spec asked for them.
   - Saving with no changes shows "Cliente guardado" without sending a request.
