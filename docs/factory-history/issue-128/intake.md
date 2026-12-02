DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: yes

## Summary
- Accepted: build the Next.js `/login` screen, route `/login` to Next in nginx, and remove the Jinja login page and Flask's `GET/POST /login`.
- Both dependencies are merged: #123 (front container and proxy, PR #209) and #127 (API client and session, PR #208).
- Two small trims: `frontend/src/features/shell/nav.ts` does not exist yet (the shell is the next task) and the login screen has no old Spanish URL, so there is nothing to flip or redirect.
- Rated high risk: it replaces the only way staff sign in, and every Flask redirect to the login page has to keep working once the Flask route is gone.

## Scope
Build:
- A Next route at `/login` (thin `app/` route; the screen in `features/auth/`, following the docs/FRONTEND.md rules) with the dark brand panel (logo, slogan "Una buena señal para ti" in `brand-red` `#E53935`, large bold) and a form: *Usuario*, *Contraseña*, button *Iniciar sesión*. React Hook Form + Zod, field errors under the field (both fields required, matching today's `required`), the API's `401` shown in one top banner as "Usuario o contraseña incorrectos.", a loading state on the button that also blocks double submits, `Enter` submits, `autocomplete="username"`/`"current-password"`, focus on *Usuario* on load. A network or server error gets its own banner that says what to do. Works and checked in light and dark mode, with `loading.tsx` and `error.tsx`.
- Sign-in posts to `POST /api/auth/login` through the generated client (which sets the token cookies). On success, a full navigation (`window.location`), never the Next router, to the `next` query parameter when it passes `safeNextPath` (`frontend/src/lib/api/login-redirect.ts`, same rule as `is_safe_next`). Without a valid `next`, go to `/`: Flask's index already redirects to `landing_url()`, the first screen the user may open, or shows the "no permissions" page, so the logic is not duplicated in TypeScript.
- An already signed-in user who opens `/login` is sent on in the same way (to a valid `next`, or `/`), as Flask does today.
- `deploy/nginx/routes/login.conf` sends `location = /login` to `$front` (no `proxy_set_header`, as `deploy/nginx/routes/README.md` requires); update that README, which says no screen is routed yet.
- Delete `app/web/templates/login.html` and Flask's `GET`/`POST /login` in `app/auth/routes.py`. Keep `POST /logout`. Every `url_for("auth_routes.login", ...)` (`app/shared/auth.py`, `app/auth/api.py`) becomes a plain `/login` path that keeps the `next` parameter. Remove or rewrite the `tests/web/` tests that drive the HTML login (`test_login.py` and the helpers other web tests use to sign in, which can sign in through `/api/auth/login`), and keep a test that an anonymous Flask page still redirects to `/login?next=...`. Update the `login-redirect.ts` comment that says `/login` is still Flask, and the docs that describe the Jinja login.
- Tests: component and unit tests for the form (validation, the 401 banner, loading, `next` handling) and Storybook stories for its states. Playwright e2e for: signing in as a seeded user lands on their first permitted screen; with `next=/records` they land on the Flask records page signed in; a wrong password shows "Usuario o contraseña incorrectos.". These need Flask, Postgres and Next behind the proxy, so the spec should say how to run them locally (the docker compose stack) if they cannot run in CI. Include an `axe` check of `/login` in light and dark mode.
- The PR description carries the "Review checklist" (6 points, each with how it was verified) and the list of improvements with reasons, as the issue asks.

Left out:
- Flipping `frontend/src/features/shell/nav.ts`: it does not exist yet, and login is not a menu entry; the app shell task adds it.
- Redirecting old Spanish URLs: the login screen never had one (`/login` is unchanged).
- The app shell, password reset and invitations (out of scope in the issue).

## Why
`app/auth/routes.py` and `login.html` are small (two fields, one error message, `next` handling, signed-in redirect), and the API, the safe-`next` helper and the session provider from #127 are already in `frontend/src/lib/`, so this is one coherent pull request. It is rated high risk because it changes how every staff member signs in, and `app/shared/auth.py` and `app/auth/api.py` currently build their redirects from the Flask endpoint that this change removes.
