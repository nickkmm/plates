ESCALATE

## Summary
- Builds the Next.js `/login` screen (brand panel, React Hook Form + Zod form, sign-in through `POST /api/auth/login`, full navigation to the safe `next` or `/`).
- Routes `/login` to the front container with `deploy/nginx/routes/login.conf` and deletes Flask's `login.html` and `GET`/`POST /login`; `POST /logout` stays.
- Flask redirects now use a new `login_url()` helper in `app/shared/auth.py`; Python tests sign in through the API.
- Gate passed (1942 pytest), all four reviews PASS, every acceptance criterion met; the full-stack Playwright e2e was not run.
- Escalated because it replaces the only way staff sign in and changes proxy routing, both of which this project says a person must check before merging.

## Why
The work matches the spec and stays inside intake's Scope, and the round-1 gate and reviews all pass with no real problems in their Notes. But the change touches login and sessions, and changes the nginx routing that deploys to production on merge. Under this project's rules a person must check that before it merges. The end-to-end sign-in through the real proxy stack, which is the only place the new routing can fail, has not been run yet.

## Acceptance criteria
1. Route files and feature folder exist; lint, typecheck, test, build pass: met (build.md; the files are in the diff).
2. No hex colours or inline styles in the auth feature/route: met. I re-ran the grep and it found nothing.
3. Vitest covers empty submit, 401 banner, network banner, double submit, `assign`/`replace` targets: met (12 tests in `frontend/test/login.test.tsx`, 116 passed per build.md).
4. Dev page shows panel, slogan, focus, labels, field errors, light/dark: met (build check with Playwright screenshots, and the UI review checked it again at 1280 and 390 px).
5. Storybook a11y with the login states: met (201 passed, the stories are listed in build.md).
6. Playwright login specs listed and skipped without env: met. The full-stack run against compose was **not** done, and the PR says so. The two axe tests passed against `next dev`.
7. `login.conf` is `location = /login { proxy_pass $front; }` with no `proxy_set_header`, and the static tests pass: met. I checked the file.
8. `login.html` is gone, no `auth_routes.login`/`login.html`/`def login_post` remains, and `/logout` is kept: met. I re-ran both greps: the first found nothing, and the second matched line 20.
9. The pytest redirect and 404 tests: met (gate: 1942 passed; the test names are in build.md). The `login_url()` diff url-encodes `next`, and `refresh_continue` still passes only the safe `next`.
10. The stale comment is gone and the docs are updated: met (WEB.md, MIGRATION_PLAN.md, LOCAL_DEVELOPMENT.md, frontend/README.md, routes README).
11. The PR body has a 6-point Review checklist, Parity, and Improvements: met. I read the body of PR #211.

## For the human
Recommendation: don't merge yet

The code looks correct and complete. Hold the merge until you have done these checks yourself, because merging deploys to production and this PR replaces the login:

1. **Run the full stack once** (`docker compose up -d --build`, then `E2E_BASE_URL=http://localhost:8090 E2E_USERNAME=... E2E_PASSWORD=... npm run e2e` in `frontend/`). Also sign in by hand through `http://localhost:8090/login`, including `/login?next=/records` and a wrong password. Nobody has run the sign-in through the proxy yet.
2. **Deploy risk**: after merge, `/login` is served only by the `front` container. If that container fails to start or the proxy route breaks in production, no one can sign in, because Flask no longer has a fallback login. Confirm the front container from #123 is healthy in production before merging.
3. **Auth surface** (login, sessions, redirects): review `app/shared/auth.py` (`login_url`, `_refuse`), `app/auth/api.py` (`refresh_continue`, `logout_continue`), `app/auth/routes.py`, `frontend/src/features/auth/components/login-screen.tsx`, and `deploy/nginx/routes/login.conf`.
4. Small follow-ups from the reviews:
   - `CLAUDE.md` still says `login.py` is "shared by the Jinja `/login` and `/api/auth`", which is now stale.
   - The security review suggests an nginx `limit_req` on `/api/auth/login`, now that it is the only way to sign in. This was not a regression.
   - The PR body gives the slogan contrast as 3.3:1, while the UI review measured about 3.9:1. Both pass for large bold text.
