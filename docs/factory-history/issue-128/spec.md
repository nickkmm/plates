# Next.js login page served at /login

> Issue #128: Build the Next.js login page and route /login to it

## Summary
- Build the `/login` screen in Next (`frontend/src/app/(auth)/login/` + `frontend/src/features/auth/`): dark brand panel with logo and the red slogan, and a form that signs in through `POST /api/auth/login`.
- After sign-in (and for a user who is already signed in) do a full navigation to the safe `next`, or to `/`, where Flask's index already picks the first screen the user may open.
- Route `/login` to Next with `deploy/nginx/routes/login.conf`, then delete `login.html` and Flask's `GET`/`POST /login`. `POST /logout` stays.
- Flask's redirects to the login page become a plain `/login?next=...` path. The tests that drove the HTML login now sign in through `/api/auth/login`.
- Intake trimmed two items: there is no `nav.ts` to flip yet, and there is no old Spanish URL to redirect.

## Context
**Today's login (to be removed).**
- `app/auth/routes.py`: `GET /login` redirects a user with a valid access token (`current_user()`) to `landing_url()`. Otherwise it renders `login.html` with `next` when `is_safe_next` accepts it.
- `POST /login` strips the username and calls `auth_login.sign_in`. On success it sets the token cookies and redirects to the safe `next` or to `landing_url(permissions)`. On failure it re-renders with "Usuario o contraseña incorrectos." and status 401. `POST /logout` lives in the same file and stays.
- `app/web/templates/login.html`: the fields Usuario (`autocomplete="username"`, `autofocus`, `required`) and Contraseña (`autocomplete="current-password"`, `required`), a hidden `next`, the button "Entrar" and one error box.
- The blueprint is registered in `app/web/app.py` (`auth_routes_bp`). Its `_nav.html` uses `url_for('auth_routes.logout')`, which keeps working.

**Redirects that name the Flask endpoint.**
- `app/shared/auth.py` `_refuse()` returns `redirect(url_for("auth_routes.login", next=_next_target()))`.
- `app/auth/api.py` `refresh_continue` (line ~142) and `logout_continue` (line ~158) use `url_for("auth_routes.login", ...)`.
- `app/shared/auth.py` must not import domain packages. It names endpoints through `url_for`, and once the endpoint is gone a plain path is needed.
- `tests/web/test_auth.py` `guarded_app` registers a stand-in `auth_routes.login` endpoint for exactly this reason.

**JSON API (unchanged).**
- `POST /api/auth/login` (`app/auth/api.py`) answers 200 with `LoginResponse` and both cookies.
- It answers 400 `invalid_body`, and 401 `invalid_credentials` with the message "Usuario o contraseña incorrectos.".
- It logs `login: user=... roles=...` through `app/auth/login.py`.
- `/` (`app/web/app.py` ~line 250) redirects to `landing_url()`, or answers 403 `no_permissions.html`.

**Front end (from #127 and #123).**
- `frontend/src/lib/api/client.ts`: the `api` openapi-fetch client (same origin, `X-Requested-With`). It never refreshes on a 401 from `/api/auth/login`.
- `frontend/src/lib/api/errors.ts`: `ApiError`, `unwrap`, `NETWORK_MESSAGE`, `UNEXPECTED_MESSAGE`.
- `frontend/src/lib/api/login-redirect.ts`: `safeNextPath`, which matches `is_safe_next` and returns `/` for anything unsafe. `loginRedirectPath` skips the redirect when already on `/login`. A comment above `redirectToLogin` says "/login is still the Flask page".
- `frontend/src/lib/auth/`: `SessionProvider` and `useSession()` (`status` is one of `loading`, `authenticated`, `unauthenticated` or `error`), mounted for every route in `src/app/providers.tsx`. The session query key is `sessionKeys.me()`.
- Existing pieces to reuse:
  - `src/components/ui/`: `button`, `input`, `label` (shadcn).
  - `src/components/skeleton-variants.tsx`.
  - The root `src/app/loading.tsx` and `error.tsx` show the pattern.
  - Logo: `frontend/public/logo_ingse.png`.
  - Tokens in `src/styles/globals.css`: `--brand-red`, `--ink-900`, `--ink-800`, `--brand-yellow`, mapped as `bg-ink-800`, `text-brand-red` and so on. `docs/FRONTEND.md` "Visual identity" reserves `brand-red` for the login slogan, and primary buttons are `brand-yellow` with `ink-900` text.
- `src/features/` is empty (`.gitkeep`). Layer rules are in `frontend/eslint.config.mjs` (boundaries) and `docs/FRONTEND.md`. `docs/FRONTEND.md` already lists `(auth)/login/page.tsx` in its tree.
- Tests:
  - Vitest specs live in `frontend/test/*.test.tsx` (see `session.test.tsx` and `page.test.tsx` for how the API is mocked).
  - Storybook stories sit next to components (`*.stories.tsx`). `e2e-storybook/stories.spec.ts` runs axe on every story in light and dark.
  - Playwright: `frontend/playwright.config.ts` points at `next dev` on port 3000. Its one spec is `frontend/e2e/smoke.spec.ts`. CI (`.github/workflows/test.yml`) does not run Playwright e2e.

**Proxy.**
- `deploy/nginx/nginx.conf` includes `/etc/nginx/routes/*.conf` before `location /` (Flask).
- `deploy/nginx/routes/README.md` describes the one-file-per-screen pattern (`proxy_pass $front;`, never `proxy_set_header`). It says no screen is routed yet.
- The full stack is `docker compose` (`web`, `front`, `proxy` on `127.0.0.1:8090`).
- The CI `nginx` job runs `nginx -t` with `routes/` mounted. `tests/test_nginx_conf.py` checks `nginx.conf` statically.

**Python tests that use the HTML login.**
- `tests/web/test_login.py` (class `TestLogin` and others).
- `tests/web/_helpers.py::log_in` (`POST /login`), used by `tests/web/conftest.py`, `test_csrf.py`, `test_permissions.py`, `test_token_flow.py` and `test_users.py`.
- `tests/web/test_csrf.py::TestLogin` and its `_log_in`/`_token(client, "/login")`.
- `tests/api/test_auth_api.py::_admin_web_client` (~line 97) and `test_csrf_stays_on_but_the_api_is_exempt` (~line 180).
- `tests/web/test_public_routes.py` lists `/login` as a public route.
- `tests/api/_helpers.py::api_login` already signs in through `/api/auth/login`.

**Docs that describe the Jinja login.**
- `docs/WEB.md`: route table line 40, "Login" bullets ~156-165, line ~284, public routes ~406, and the `login.html` template row ~516.
- `docs/MIGRATION_PLAN.md` line 91.
- Docstrings in `app/web/app.py` (lines 24 and 39), `app/auth/routes.py`, `app/auth/__init__.py`, `app/auth/login.py` line 1, `app/shared/auth.py` line 13 and `app/web/navigation.py` line 57.
- `frontend/README.md` ("Today it holds the skeleton... no screen is built yet").
- `deploy/nginx/routes/README.md`.

## Requirements
1. **Route.** Add `frontend/src/app/(auth)/login/page.tsx`. It is thin: it renders the screen exported from `@/features/auth`, plus `loading.tsx` (a skeleton built from existing skeleton components) and `error.tsx` in the same folder. The page title is "Iniciar sesión" (Next `metadata`).
2. **Feature folder** `frontend/src/features/auth/`, following docs/FRONTEND.md "Rules":
   - `schemas.ts`: a Zod schema with `username` (trimmed, required) and `password` (required, not trimmed).
   - `api/`: a query-key-free mutation hook, for example `useLogin`, that calls `api.POST("/api/auth/login", { body })` through `unwrap`.
   - `components/`: one component per file, each under ~150 lines. At least a brand panel component (renders props or nothing), a form component and the screen layout.
   - `index.ts`: the public API.
   - No component both fetches and renders unrelated props. No inline styles, no hex colors outside `globals.css`.
3. **Brand panel.**
   - A dark panel (`ink-800`/`ink-900` tokens) with the INGSE logo (`/logo_ingse.png` through `next/image`, `alt="INGSE"`).
   - The slogan "Una buena señal para ti" in `text-brand-red`, large and bold.
   - On narrow screens the panel stacks above the form or shrinks, and the form stays usable with no horizontal scroll at 360 px.
4. **Form.**
   - React Hook Form + Zod resolver.
   - Labelled fields *Usuario* (`autocomplete="username"`, focused on load) and *Contraseña* (`type="password"`, `autocomplete="current-password"`).
   - The submit button *Iniciar sesión* is the primary (`brand-yellow`) variant of `src/components/ui/button`.
   - `Enter` in either field submits (a native `<form>` submit).
   - An empty field shows its error under the field, tied with `aria-describedby`/`aria-invalid`: "Escribe tu usuario." / "Escribe tu contraseña.".
5. **Submitting.**
   - While the request runs, the button is disabled and shows a loading label ("Iniciando sesión…") with an accessible busy state. A second submit sends no second request.
   - A 401 shows the API's message ("Usuario o contraseña incorrectos.") in one banner above the form (`role="alert"`), and the password field is cleared and focused.
   - Any other failure shows the same banner with the `ApiError` message from `errors.ts`: `NETWORK_MESSAGE` for a network error, the API message or `UNEXPECTED_MESSAGE` otherwise.
   - The banner clears on the next submit.
6. **Destination.**
   - On success, navigate with `window.location.assign(target)`, never the Next router.
   - `target` is `safeNextPath(next)` when the `next` query parameter is present, otherwise `/`. `safeNextPath` already returns `/` for an unsafe value.
   - Read `next` with `nuqs` or `useSearchParams`. The page must still build, so wrap it in `Suspense` if needed.
   - Do not port `landing_url` to TypeScript: Flask's `/` already picks the first permitted screen or shows `no_permissions.html`.
7. **Already signed in.**
   - When `useSession().status` becomes `authenticated` on `/login`, navigate with `window.location.replace(target)`, using the same `target` rule.
   - While the session is `loading` the form may render, but it must not flash an error.
   - `unauthenticated` and `error` show the form.
8. **Proxy.**
   - Add `deploy/nginx/routes/login.conf` with exactly `location = /login { proxy_pass $front; }`, and no `proxy_set_header`.
   - Update `deploy/nginx/routes/README.md`: `login.conf` is the first routed screen, and replace the "no screen is routed yet" sentence.
   - Extend `tests/test_nginx_conf.py` with a static test that every `deploy/nginx/routes/*.conf` has no `proxy_set_header`, and that `login.conf` sends `= /login` to `$front`.
9. **Flask removal.**
   - Delete `app/web/templates/login.html`.
   - Delete the `GET /login` and `POST /login` views from `app/auth/routes.py`, with the imports they alone used. Keep the `auth_routes` blueprint, `POST /logout` and its registration.
   - Update the module docstring.
10. **Redirects.**
    - Add one shared helper in `app/shared/auth.py`, for example `LOGIN_PATH = "/login"` and `login_url(next_path: str | None) -> str`. It returns `/login`, or `/login?next=<url-encoded>` when given a next path.
    - Use the helper in `_refuse()` and in `app/auth/api.py` `refresh_continue` and `logout_continue`.
    - Keep current behaviour: `next` is `_next_target()` in `_refuse()`, and only the safe `next` in `refresh_continue`.
    - No remaining `url_for("auth_routes.login"...)` anywhere.
    - Remove the stand-in `auth_routes.login` endpoint from `tests/web/test_auth.py::guarded_app` and update its docstring.
11. **Python tests.**
    - Change `tests/web/_helpers.py::log_in` to post JSON to `/api/auth/login` (with `X-Requested-With: XMLHttpRequest`), or reuse `tests/api/_helpers.py::api_login`. Its callers keep working.
    - Rewrite or remove the HTML-login tests in `tests/web/test_login.py`, `tests/web/test_csrf.py::TestLogin` (and its `_token(client, "/login")` use), and `tests/api/test_auth_api.py` (`_admin_web_client`, which reads its CSRF token from a page that still exists, and `test_csrf_stays_on_but_the_api_is_exempt`).
    - Keep coverage of these behaviours:
      - An anonymous GET of a Flask page redirects to `/login?next=<path and query>`.
      - A signed-in user reaches a protected page.
      - The production role's `/` lands on `/produccion`.
      - A successful API login is logged.
      - An expired session's `refresh_continue` and `logout_continue` redirect to `/login`, with `next` when safe.
    - Add a test that `GET /login` and `POST /login` on the Flask app now answer 404 (and 405/404 for POST), and remove `/login` from `tests/web/test_public_routes.py`'s public list.
12. **Front-end comment and docs.**
    - Update the comment on `redirectToLogin` in `frontend/src/lib/api/login-redirect.ts` (`/login` is now Next, but a full navigation is still used because the page may be a Flask page).
    - `docs/WEB.md`: route table, "Login" bullets, public routes and templates table. Say `/login` is the Next screen behind the proxy.
    - `docs/MIGRATION_PLAN.md`: mark login as moved, if the plan tracks that.
    - `frontend/README.md`: the first screen and how to run the login e2e.
    - `docs/LOCAL_DEVELOPMENT.md`: Flask alone on its port no longer serves `/login`. Sign in through the proxy stack, or `/api/auth/login`.
    - The docstrings listed in Context.
13. **Unit and component tests** (Vitest, `frontend/test/`):
    - Empty fields show both field errors and send no request.
    - Valid input calls `/api/auth/login` with the trimmed username.
    - The button is disabled while pending, and a double submit sends one request.
    - A 401 shows "Usuario o contraseña incorrectos." in a `role="alert"` banner.
    - A network failure shows `NETWORK_MESSAGE`.
    - Success with `?next=/records` calls `window.location.assign("/records")`, `?next=//evil.com` assigns `/`, and no `next` assigns `/`.
    - An authenticated session calls `window.location.replace`.
14. **Storybook stories** for the brand panel and the form in their states: default, field errors, submitting, 401 banner, network-error banner, and long username text. They must pass `npm run storybook:a11y` (light and dark).
15. **Playwright e2e** in `frontend/e2e/login.spec.ts`, run against the full stack behind the proxy:
    - The base URL comes from `E2E_BASE_URL` (for example `http://localhost:8090`), and the credentials from `E2E_USERNAME`/`E2E_PASSWORD`.
    - The specs `test.skip` with a clear reason when those are unset, so `npm run e2e` (smoke on `next dev`) keeps working.
    - When `E2E_BASE_URL` is set, `playwright.config.ts` uses it as `baseURL` and starts no `webServer`.
    - Tests:
      - Sign-in lands off `/login` on a Flask page (the user's first permitted screen).
      - Sign-in from `/login?next=/records` lands on `/records`, rendered by Flask and signed in.
      - A wrong password shows "Usuario o contraseña incorrectos." in the banner.
      - `@axe-core/playwright` reports no violations on `/login` with `colorScheme` `light` and `dark`.
    - Document the run in `frontend/README.md`: `docker compose up -d --build`, a user in that database, then `E2E_BASE_URL=http://localhost:8090 E2E_USERNAME=... E2E_PASSWORD=... npm run e2e`.
16. **PR description.** It carries a "Review checklist" section with the 6 points of docs/FRONTEND.md "Mandatory review", each with how it was verified, and a list of the improvements over the issue, prototypes and docs with reasons, or "none".
    - Under "Parity with today" it lists every behaviour of `login.html` and `routes.py`, and the documented decisions: the button label changes from "Entrar" to "Iniciar sesión" (the issue says so), and the redirect without `next` goes to `/` instead of computing `landing_url` (same final screen).

## Acceptance criteria
1. `frontend/src/app/(auth)/login/page.tsx`, `loading.tsx` and `error.tsx` exist, and `frontend/src/features/auth/` contains `schemas.ts`, `api/`, `components/` and `index.ts`. `cd frontend && npm run lint && npm run typecheck && npm run test -- --run && npm run build` pass, and the build output lists the `/login` route.
2. `grep -rn "#[0-9A-Fa-f]\{6\}\|style=" frontend/src/features/auth frontend/src/app/\(auth\)` finds nothing.
3. `cd frontend && npm run test -- --run` includes passing tests for:
   - field errors on empty submit (no request sent)
   - the 401 banner text "Usuario o contraseña incorrectos."
   - the network-error banner
   - the disabled button while pending (one request on double submit)
   - `window.location.assign` with `/records` for `?next=/records`, and `/` for `?next=//evil.com` and for no `next`
   - `window.location.replace` when the session is authenticated
4. Running `npm run dev` and opening http://localhost:3000/login shows the dark panel with the logo and the red slogan "Una buena señal para ti", the *Usuario* field focused, *Contraseña*, and the button *Iniciar sesión*. Pressing Enter with empty fields shows "Escribe tu usuario." and "Escribe tu contraseña." under the fields. The screen is readable in both light and dark OS themes.
5. `cd frontend && npm run build-storybook && npm run storybook:a11y` passes and includes stories for the login form states listed in Requirement 14.
6. `cd frontend && npx playwright test --list` lists `e2e/login.spec.ts` with the sign-in, `next=/records`, wrong-password and light/dark axe tests. Without `E2E_BASE_URL` they are reported as skipped, not failed. With the compose stack up and the env vars set, `npm run e2e` passes them; the PR says whether that run was done.
7. `deploy/nginx/routes/login.conf` contains `location = /login` with `proxy_pass $front;` and no `proxy_set_header`. `pytest tests/test_nginx_conf.py` passes, including the new routes test.
8. `app/web/templates/login.html` does not exist. `grep -rn "auth_routes.login\|login.html\|def login_post" app tests` finds nothing. `grep -n "@bp.post(\"/logout\")" app/auth/routes.py` still matches.
9. `pytest tests/web tests/api` passes, including:
   - an anonymous `GET /records/5?x=1` redirects to `/login` with `next=/records/5?x=1`
   - Flask `GET /login` answers 404
   - `refresh_continue` without a refresh cookie redirects to `/login?next=...`
   - `logout_continue` redirects to `/login`
10. `grep -n "still the Flask page" frontend/src/lib/api/login-redirect.ts` finds nothing. `docs/WEB.md` no longer lists `login.html` or a Flask `GET/POST /login` route, and describes `/login` as the Next screen. `deploy/nginx/routes/README.md` no longer says no screen is routed. `frontend/README.md` explains how to run the login e2e.
11. The PR description has a "Review checklist" section with 6 numbered points, each saying how it was verified, and an improvements list (or "none") with reasons.

## Out of scope
- Creating or flipping `frontend/src/features/shell/nav.ts`, and the app shell or nav in general (the next task).
- Redirects from old Spanish URLs: login never had one.
- Password reset, invitations, "remember me", a show-password toggle, rate limiting, or changes to `/api/auth/*` or `openapi.json`.
- Removing or changing Flask `POST /logout`, `/api/auth/refresh/continue` or `/api/auth/logout/continue` (phase 6).
- Porting `landing_url` or the permission-to-screen mapping to TypeScript.
- Routing any other screen to Next, changing `deploy/nginx/nginx.conf`, or adding Playwright e2e to CI.
- Server-side session checks in the page (`getServerApi`) or a Next middleware or proxy for auth.
- Editing `factory/checks.sh` or `factory/config.json`.

## Assumptions
- **Without `next`, go to `/`.** Flask's index already resolves `landing_url()` or the no-permissions page, so the result matches today without duplicating the logic (intake's call).
- **The signed-in check is client side through `useSession()`.** It reuses #127's provider and needs no `API_INTERNAL_URL`. It also signs in a user whose access token expired but whose refresh token is valid, which is a small improvement over Flask's access-token-only check.
- **Field error copy is "Escribe tu usuario." / "Escribe tu contraseña.", and the loading label is "Iniciando sesión…".** These follow the UX copy rules (tú, what to do); the issue gives no exact text.
- **The button label changes from "Entrar" to "Iniciar sesión".** The issue names it.
- **On a 401, the password is cleared and focused.** This is the usual behaviour and matches the old page, which re-rendered with an empty password.
- **E2E credentials come from env vars and the specs skip without them.** The repo has no seeded e2e user and CI does not run the proxy stack. Seeding a fixed user in a shared database would be a product or security decision.
- **The login route test is static (`tests/test_nginx_conf.py`).** CI's `nginx -t` job already validates the syntax.
