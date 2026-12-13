ESCALATE

## Summary
- Issue #131 (phase-4 pilot): `/customers` is now a Next screen. It has a searchable, type-filtered table and a side panel where you edit a customer and see their ownership cards. It uses the existing `/api/customers` API, which this PR does not change.
- The Flask customer routes, templates and web tests are deleted, and the Jinja links now point to `/customers` or `/customers?customer=<id>`. A new `deploy/nginx/routes/customers.conf` sends both paths to Next in production.
- Round 2 answered your feedback ("lo de 21dev"). The builder recorded five 21st.dev references and applied three of them: a "N clientes" count, a type and document line under the panel title, and the form grouped into three fieldsets.
- Round 2: `GATE: PASS` on 552066a (1966 pytest tests), and all four reviews are `VERDICT: PASS` with no findings. The builder reports that lint, typecheck, Vitest, Playwright and Storybook a11y pass.
- Recommendation: don't merge yet. This PR changes hosting config and moves a route-permission check, and the screen has still not been looked at live on a phone.

## Why
Every acceptance criterion is met and the change stays inside intake's Scope. However, the PR adds an nginx route file, which is hosting config, and it moves the `customers.manage` page check from a Flask decorator to a client-side `usePermission` gate in Next. The API still enforces that permission. In this project, both changes need a person to check them before merging. There is also a process note to know about: in round 2, `mcp__21st__check` sent the customers component source to 21st.dev, which `docs/FRONTEND.md` forbids. Those files hold no secrets or customer data and are already public in this repo, and the builder stopped using `check` once the coordinator withdrew the instruction.

## Acceptance criteria
1. Playwright: search, edit the phone, toast, the phone kept after reload: met. build.md reports `e2e/customers.spec.ts` with 5 passed in both rounds. I did not run it again.
2. `/customers/12` lands on `?customer=12`, and the redirect is permanent: met. I checked `frontend/next.config.ts`: the source is `/customers/:id(\\d+)` with `permanent: true`. The Playwright run is reported.
3. A 409 shows under Nombre, and axe passes in light and dark: met, according to the same spec (reported).
4. The templates and `routes.py` are deleted, the grep is empty, and Flask answers 404: met. I ran `grep -rnE "customers\.customer|url_for\('customers" app` in the worktree and it found nothing (exit 1). The three files are deleted in the diff.
5. `landing_url` returns `/customers`, and the declaration links go to `?customer=<id>`: met. I read `nav_url()` in `app/web/navigation.py`. The pytest cases are reported, and the gate passes.
6. `customers.conf` has two locations with only `proxy_pass $front;`, and the README lists it: met. I read the file.
7. The nav entry has `legacy: false`, and `shell-nav.test.ts` asserts it: met (diff).
8. The feature folder and the route files exist: met (diff stat).
9. PATCH sends only the changed fields, and invalidates the lists and writes the detail: met, according to the Vitest test (reported). The round-1 approver checked `use-update-customer.ts`, and round 2 did not change it.
10. A type change disables and clears the excluded fields: met, according to the Vitest test (reported). Round 2 regrouped `customer-form-fields.tsx` into fieldsets, and the 19 customers Vitest tests still pass.
11. A 400 `invalid_fields` error shows under Tipo de cliente: met (Vitest, reported).
12. An unknown id shows "No encontramos este cliente" in the panel: met (Vitest, reported).
13. Stories for every new presentational component, and storybook:a11y passes: met. 62 passed after round 2 (reported).
14. FRONTEND.md, WEB.md and CLAUDE.md are updated: met (diff). Round 2 also updated FRONTEND.md for the new UI touches.
15. The PR body has the review checklist, parity decisions, improvements and pilot report: met, as reported in build.md. Round 2 added a "Design references (21st.dev)" section to the PR body.

## For the human
Recommendation: don't merge yet.

1. **Hosting (the nginx route).** After this merges, production nginx sends `/customers` and `/customers/*` to the Next container, and Flask answers 404 on those paths. `.github/workflows/deploy.yml` already runs `docker compose restart proxy` so that a new `routes/*.conf` is picked up. Confirm that the new front-end image is running before or together with that restart, so the screen does not fall into a gap.
   - Files: `deploy/nginx/routes/customers.conf`, `deploy/nginx/routes/README.md`, `frontend/next.config.ts`.
2. **Route permissions.** The Flask `customers.manage` page check is gone. Now `frontend/src/features/customers/components/customers-screen.tsx` (`usePermission`) decides what the screen shows, and `/api/customers` still enforces the permission: reads accept `customers.manage` or `orders.capture`, and writes need `customers.manage`. Check these three things:
   - a point-of-sale user who opens `/customers` sees "Sin permiso para esta pantalla" and no data;
   - a signed-out visitor goes to login;
   - "Clientes" is still hidden in the Jinja nav for users without `customers.manage` (`app/web/navigation.py`, `nav_url()`).
3. **A live look.** No reviewer could run a browser. Open `/customers` with `factory/bin/local-env` at 375 and 1280 px, in light and dark mode. Look for:
   - whether the ownership-cards table (`frontend/src/features/customers/components/ownership-cards.tsx`) scrolls sideways inside the panel on a phone, since the UX profile bans nested scrollbars;
   - whether "Cancelar" and "Guardar cambios" stay on one line;
   - how long names and the new summary line wrap;
   - the spacing under the new fieldset legends (`customer-form-fields.tsx`).
4. **Process (no action on the code).** In round 2, `mcp__21st__check` sent the customers component files to 21st.dev, which `docs/FRONTEND.md` forbids. Nothing sensitive was in them. Decide whether the factory prompts need a guard so this does not happen again.
5. **Minor points (fine as follow-ups):** saving with no changes shows "Cliente guardado" without sending a request; there is no discard prompt when you close the panel with unsaved edits.
