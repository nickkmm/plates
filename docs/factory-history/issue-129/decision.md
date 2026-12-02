ESCALATE

## Summary
- Builds the Next app shell for issue #129: a sidebar filtered by permission, a top bar (search, theme, user menu with "Cerrar sesión"), a Ctrl/Cmd+K palette with a `registerCommands` API, and Spanish not-found, error, loading and no-permission pages.
- Adds `deploy/nginx/routes/shell.conf`, so in production `/` (where every user lands after login) is now served by Next instead of Flask's `index()`.
- Round 1: the UI review asked for the yellow primary button on the status pages. Round 2 fixed that, and all four reviews and the gate now pass at commit 56cb004.
- Escalated because the change touches deploy/hosting config (the nginx route) and the post-login landing, logout and permission-filtered navigation, which this project asks a person to check before merging.

## Why
Every acceptance criterion is met with convincing evidence, the final round's gate and all four reviews pass with no real problems in their Notes, and the change stays inside intake's Scope. It still needs a person: it changes the nginx routing that deploys on push to `main`, and it replaces the Flask post-login landing with a client-side redirect and moves logout and permission-based navigation into the new shell.

## Acceptance criteria
1. Producción-only user sees only "Producción"/"Tablero", admin sees four groups and ten entries: met. Playwright `e2e/shell.spec.ts` passes (build.md, re-run by review-ux in round 1). I checked `visibleNavGroups` in `nav.ts`: it drops entries the user lacks and empty groups.
2. Ctrl+K, "Inventario", Enter goes to `/inventory`: met, same Playwright spec.
3. `/no-existe` shows the Spanish not-found page, axe is clean in light and dark: met, same spec. review-ui round 2 also ran axe on its own.
4. `/` lands the admin on `/ingest` and the production user on `/produccion`, empty permissions show "Sin permisos", logout posts and ends on `/login`: met, same spec. I checked that the target comes only from `nav.ts` (`landingItem`), never from the URL.
5. 375px drawer with Esc and focus return, collapse remembered at 1280px: met, Playwright plus a Vitest localStorage test.
6. `nav.ts` has every entry with `legacy: true`, and `landingHref` follows `NAV_ITEMS`: met. I checked it myself: all ten entries and permission codes match the spec, every one is legacy, and `LANDING_ORDER` matches the spec's NAV_ITEMS order.
7. `registerCommands` is exported from `index.ts` and filtered by permission: met. I saw the export, and `test/shell.test.tsx` covers it.
8. `shell.conf` has `location = / { proxy_pass $front; }` and no `proxy_set_header`: met. I read the file. `nginx -t` was not run locally and is left to the CI `nginx` job.
9. lint, typecheck, Vitest (136), gen:api:check and build pass: met, per build.md.
10. Storybook a11y scan passes (237): met, per build.md.
11. No hex colours or inline styles in the shell: met. I re-ran the grep and it found nothing.
12. Docs updated (FRONTEND, WEB, LOCAL_DEVELOPMENT, MIGRATION_PLAN, routes README, ARCHITECTURE, frontend README): met. I read the WEB.md and MIGRATION_PLAN.md diffs.
13. The PR description has the Review checklist and the improvements list: met, per build.md (I did not re-read PR #215).

## For the human
Recommendation: don't merge yet

The work looks complete and well tested. The project's rules still ask a person to check these points before merging, because a merge to `main` deploys to production:

1. **Deploy/hosting config: `deploy/nginx/routes/shell.conf`.** After deploy, `/` goes to `plates-front`. Make sure the CI `nginx` job (`nginx -t`) passes on PR #215. Also make sure the production `plates-front` container serves this build, since a stale front end would answer `/` with the old placeholder. Remember the deploy gotcha that `plates-proxy` must be restarted or reloaded to pick up a new route file (PR #214 handles this on deploy).
2. **Sessions and post-login landing.** Login now ends on a client-side redirect from Next instead of Flask's `landing_url()`. Sign in once with an admin, a production user and a user with no role. Each should land on the same screen as today (`/ingest`, `/produccion`, "Sin permisos"). An unauthenticated visit to `/` should end on `/login` and not stay on the skeleton. Files: `frontend/src/features/shell/components/landing-redirect.tsx`, `frontend/src/features/shell/components/app-shell.tsx`.
3. **Logout.** "Cerrar sesión" calls `POST /api/auth/logout` and navigates to `/login` only on success. Check that the cookies are really cleared. File: `frontend/src/features/shell/api/use-logout.ts`.
4. **Route permissions.** Hiding entries in the sidebar is only cosmetic. Every Flask screen still enforces its own permission, and no backend changed. Confirm that `LANDING_ORDER` in `frontend/src/features/shell/nav.ts` should stay a hand-kept mirror of `NAV_ITEMS` in `app/web/navigation.py`.
5. **Accepted spec decision.** The no-permission page now answers HTTP 200 instead of Flask's 403.

Non-blocking follow-ups from the reviews: run axe with the palette open. Give "Sin permisos" its own tab title and an empty-sidebar hint. Future `registerCommands` sources must keep `href` a same-origin path.
