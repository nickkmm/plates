STATUS: READY

# Build: Next.js login page served at /login

## Summary
- Builds the `/login` screen in Next.js: a dark brand panel with the logo and the red slogan, and a React Hook Form + Zod form that signs in through `POST /api/auth/login`.
- After a successful sign-in, or when the user is already signed in, the page does a full navigation to the safe `next`, or to `/` when there is none.
- Adds `deploy/nginx/routes/login.conf`, which sends `/login` to Next. Flask's `login.html` and `GET`/`POST /login` are deleted, and Flask's redirects now go to `login_url()`.
- The Python tests now sign in through `/api/auth/login`. Adds Vitest tests, Storybook stories and a Playwright e2e spec for the login, and updates the docs.
- Draft PR: https://github.com/nickkmm/plates/pull/211

## Changes
- `frontend/src/app/(auth)/login/page.tsx`, `loading.tsx`, `error.tsx`: the route. The page sets the "Iniciar sesión" title and renders `LoginScreen` inside `Suspense`. `loading.tsx` uses `SkeletonBlock`.
- `frontend/src/features/auth/`:
  - `schemas.ts`: `loginSchema`. The username is trimmed and required; the password is required and not trimmed.
  - `api/use-login.ts`: `useLogin`, a mutation that calls `api.POST("/api/auth/login")` through `unwrap`.
  - `components/brand-panel.tsx`: `BrandPanel`, presentational.
  - `components/login-form.tsx`: `LoginForm`, presentational, with RHF + Zod, aria-linked field errors, the alert banner, and the primary button with its loading state.
  - `components/login-layout.tsx`: `LoginLayout`, the screen layout.
  - `components/login-screen.tsx`: `LoginScreen`, the connected component. It reads `next` with nuqs, uses `useSession` and `useLogin`, guards against a double submit, and navigates with `assign` or `replace`.
  - `index.ts`: the public API.
  - Stories for the brand panel and the form.
- `frontend/test/login.test.tsx`: 12 Vitest tests.
- `frontend/e2e/login.spec.ts`: the stack e2e, which skips without `E2E_BASE_URL`/`E2E_USERNAME`/`E2E_PASSWORD`.
- `frontend/playwright.config.ts`: uses `E2E_BASE_URL` as `baseURL` and starts no `webServer` when it is set.
- `frontend/e2e/smoke.spec.ts`: skipped when `E2E_BASE_URL` is set.
- `frontend/src/lib/api/login-redirect.ts`: updates the comment on `redirectToLogin`. Removes `src/features/.gitkeep`.
- `deploy/nginx/routes/login.conf` is new. `deploy/nginx/routes/README.md` now says `login.conf` is the first routed screen.
- `tests/test_nginx_conf.py`: new tests that the route files set no `proxy_set_header` and that `login.conf` sends `= /login` to `$front`.
- `app/shared/auth.py`: adds `LOGIN_PATH` and `login_url()`, now used by `_refuse()`.
- `app/auth/api.py`: `refresh_continue` and `logout_continue` use `login_url()`.
- `app/auth/routes.py`: keeps only `POST /logout`, and its docstring is updated.
- `app/web/templates/login.html`: deleted.
- Docstrings updated in `app/web/app.py`, `app/auth/__init__.py`, `app/auth/login.py` and `app/web/navigation.py`.
- Tests:
  - `tests/web/_helpers.py::log_in` now posts JSON to `/api/auth/login`.
  - `tests/web/test_login.py` is rewritten, with new `TestFlaskNoLongerServesLogin` tests (GET 404, POST 404/405).
  - `test_token_flow.py` gets `TestNoFlaskLogin`, and its logout test signs in through the API.
  - `test_csrf.py::TestLogin` now checks that the API login needs no CSRF token.
  - `test_auth_api.py`: `_admin_web_client` signs in through the API, and the CSRF-on check uses `/logout`.
  - Small updates in `test_users.py`, `test_roles.py` and `test_role_admin.py`.
  - `test_auth.py`: the stand-in login endpoint is removed and `TestLoginUrl` is added.
  - `test_public_routes.py`: `/login` is removed from the public list.
- Docs: `docs/WEB.md` (route table, "Login", the API table, public routes, the templates table), `docs/MIGRATION_PLAN.md` (login marked as moved), `docs/LOCAL_DEVELOPMENT.md` (Flask alone no longer serves `/login`), `frontend/README.md` (the first screen and the login e2e).

## Acceptance criteria
1. [x] The route files and the feature folder exist. `npm run lint && npm run typecheck && npm run test -- --run && npm run build` passes (with `gen:api:check` too), and the build output lists `└ ○ /login`.
2. [x] `grep -rn "#[0-9A-Fa-f]\{6\}\|style=" frontend/src/features/auth "frontend/src/app/(auth)"` finds nothing.
3. [x] `npm run test -- --run`: 116 passed, including the 12 tests in `test/login.test.tsx`. They cover the empty-submit field errors with no request, the 401 banner, the network banner, the disabled button and a double submit sending one request, `assign` to `/records` and to `/` (for `//evil.com` and for no `next`), `replace` when authenticated, and the banner clearing on the next submit.
4. [x] I ran `next dev` on port 5430 and drove it with a Playwright script, because the `agent-browser` CLI is not installed here. The page showed:
   - the dark panel with the logo and the red slogan;
   - the title "Iniciar sesión", with focus in `autocomplete=username`;
   - Contraseña and the yellow "Iniciar sesión" button;
   - "Escribe tu usuario." and "Escribe tu contraseña." after pressing Enter with empty fields.
   
   Screenshots in light and dark are readable. At 360 px the panel stacks above the form and `scrollWidth` is 360.
5. [x] `npm run build-storybook && npm run storybook:a11y`: 201 passed, including `Features/Auth/BrandPanel` (Default, Narrow) and `Features/Auth/LoginForm` (Default, Field Errors, Submitting, Wrong Credentials, Network Error, Long Username, Full Screen) in light and dark.
6. [x] `npx playwright test --list` lists the sign-in, `next=/records`, wrong-password and light/dark axe tests in `login.spec.ts`. `PORT=5430 npm run e2e` without the env vars reports 5 skipped and the smoke test passed.
   - The full-stack run was **not** done: the job may not use the shared `plates-web` container or the proxy port. The PR says so.
   - The two axe tests did pass against `next dev`, run with `E2E_BASE_URL=http://localhost:5430`.
7. [x] `login.conf` has `location = /login { proxy_pass $front; }` and no `proxy_set_header`. `pytest tests/test_nginx_conf.py` passes as part of the gate, including the 2 new tests.
8. [x] `login.html` is gone. `grep -rn "auth_routes.login\|login.html\|def login_post" app tests` finds nothing, and `grep -n '@bp.post("/logout")' app/auth/routes.py` matches line 20.
9. [x] `pytest tests/web tests/api tests/test_nginx_conf.py` against `plates_test_33`: 903 passed. This includes:
   - `test_next_preserves_query_string` (`/records/5?x=1` redirects to `/login` with `next=/records/5?x=1`);
   - `test_get_login_is_404`;
   - `test_without_a_refresh_cookie_keeps_a_safe_next`;
   - `test_logout_continue_without_a_refresh_cookie_just_clears`.
10. [x] `grep "still the Flask page"` finds nothing. `docs/WEB.md` no longer lists `login.html` or a Flask `GET/POST /login`, and describes `/login` as the Next screen. The routes README no longer says no screen is routed. `frontend/README.md` has a "Login e2e" paragraph.
11. [x] PR #211 has a "Review checklist" with 6 numbered points, each saying how it was verified, an improvements list with reasons, and "Parity with today".

## Validation
- `bash factory/checks.sh` (with the DB env and `TEST_POSTGRES_DB=plates_test_33`): passed. Ruff and mypy were clean, pytest had 1942 passed, and the shell and factory script checks passed.
- `cd frontend && npm run lint`, `typecheck`, `test -- --run` (116 passed), `gen:api:check` and `build`: all passed.
- `npm run build-storybook && npm run storybook:a11y`: passed (201).
- `PORT=5430 npm run e2e`: 1 passed, 5 skipped.
- `E2E_BASE_URL=http://localhost:5430 npx playwright test e2e/login.spec.ts -g accessibility`: 2 passed.

## Log
### Round 1
- Set up `.venv` and ran `npm ci` in the worktree.
- Implemented the spec:
  - the Next login route and the auth feature;
  - the nginx route and its tests;
  - the Flask login removal and `login_url()`;
  - the Python tests moved to the API login;
  - Vitest tests, stories, the e2e spec, and the docs.
- Ran the gate and the front-end checks, and checked the page in light, dark and at 360 px. Opened draft PR #211.
- Two choices to note:
  - Usuario gets focus through `autoFocus`. RHF's `setFocus` in an effect did not focus it in jsdom.
  - The login banner stays visible when a resubmit fails client-side validation. It clears on the next request.
