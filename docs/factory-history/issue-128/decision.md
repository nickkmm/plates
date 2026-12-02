ESCALATE

## Summary
- Round 2 redesigns the Next.js `/login` screen after the owner's feedback-1. It adds the striped `ink-800` panel, a 64px logo at the top left, the red slogan and a bottom line, the "Entrar" button, the help line, a subtitle, a show/hide password toggle, a compact header on mobile and blur-first validation.
- Round 1's behaviour is unchanged. `/login` is routed to Next by `deploy/nginx/routes/login.conf`, and Flask's `login.html` and `GET`/`POST /login` are gone. `login_url()` builds the Flask redirects. Round 2 touched only `frontend/` and `docs/FRONTEND.md`.
- Round 2 gate: PASS on 7477beb, with 1942 pytest tests passing. All four reviews PASS. Vitest passed 119 tests and Storybook a11y passed 203.
- The full-stack e2e through the proxy has still not been run by the job.
- Escalated: this replaces the only staff sign-in and changes proxy routing, which deploys on merge. The new bottom line "desde 1987" is business copy that nobody has confirmed.

## Why
The work meets the spec as amended by feedback-1, stays inside intake's Scope and passes the round-2 gate and every review. However, it changes login and sessions and the production nginx routing, and this project requires a person to check those before merging. The panel's bottom line also states a founding year that the owner never gave: the owner asked for "INGSE · Señalización vial · Palmira", and the build changed it to "Señalización vial en Palmira desde 1987." to follow the no-middle-dots rule.

## Acceptance criteria
1. Route files and feature folder exist; lint, typecheck, test, gen:api:check and build pass, and the build lists `/login`: met (build.md round 2; the files are in the diff).
2. No hex colours and no `style=` in `features/auth` or `app/(auth)`: met. I re-ran the grep on 7477beb and it found nothing.
3. Vitest covers the empty submit, the 401 and network banners, the double submit, and `assign` and `replace`: met. 119 passed, including 15 in `frontend/test/login.test.tsx`. The 401 copy is now "Usuario o contraseña incorrectos. Revísalos e inténtalo de nuevo.", a deliberate audit fix, and the test was updated with it.
4. The page shows the panel, the slogan, focus, the fields, the errors, and works in light and dark: met. There are round-2 screenshots at 1280 and 375 px in both themes, and the UI review checked the page again. The button now reads "Entrar", per feedback-1, which supersedes the spec's "Iniciar sesión". The heading and title stay "Iniciar sesión".
5. Storybook a11y with the login states: met (203 passed in light and dark, including the new PasswordShown story).
6. Playwright login specs are listed and skip without the env vars: met. The full-stack run against compose was **not** done. The two axe tests passed against `next start`/`next dev`.
7. `login.conf` is exactly `location = /login { proxy_pass $front; }` with no `proxy_set_header`: met. I read the file in the diff, and `tests/test_nginx_conf.py` passes in the gate.
8. `login.html` is gone, no Flask login view is left, and `POST /logout` is kept: met (build.md greps; round 2 changed no Python).
9. The pytest redirect and 404 tests: met (gate: 1942 passed). I read `login_url()` in `app/shared/auth.py`: it url-encodes `next`, and `_refuse()` uses it.
10. The stale comment is gone and the docs are updated: met. `docs/FRONTEND.md` also documents the round-2 tokens and the panel.
11. The PR body has the 6-point Review checklist, the improvements and Parity: met (build.md says the body was updated for round 2).

## For the human
Recommendation: don't merge yet

The code is correct and complete for the redesign you asked for, but a person must check these before merging, because merging deploys to production and replaces the only sign-in:

1. **Confirm the panel copy.** The bottom line reads "Señalización vial en Palmira desde 1987." You asked for "INGSE · Señalización vial · Palmira", and the build invented the year to avoid middle dots. Check that 1987 is true, or give the exact text. It is in `frontend/src/features/auth/components/login-layout.tsx`, `brand-panel.stories.tsx` and `docs/FRONTEND.md`.
2. **Look at the redesign** in the round-2 screenshots: `round2-1280-light.png`, `round2-1280-dark.png`, `round2-375-light.png` and `round2-375-dark.png`, in the session scratchpad listed in build.md. Two choices are yours to accept or reject: the stripes fade toward the bottom (the prototype's do not), and the mobile slogan is 20px at weight 600, which may not count as large text for the 3.9:1 red-on-ink contrast.
3. **Run the full stack once.** Run `docker compose up -d --build`, then in `frontend/` run `E2E_BASE_URL=http://localhost:8090 E2E_USERNAME=... E2E_PASSWORD=... npm run e2e`. Also sign in by hand at `/login`, `/login?next=/records` and with a wrong password, and use the password toggle.
4. **Deploy risk.** After merge, only the `front` container serves `/login`, and Flask has no fallback. Confirm that the front container and the proxy are healthy in production first.
5. **Auth surface to review:** `app/shared/auth.py`, `app/auth/api.py`, `app/auth/routes.py`, `frontend/src/features/auth/components/login-screen.tsx`, `frontend/src/features/auth/components/login-form.tsx` (the password toggle) and `deploy/nginx/routes/login.conf`.
6. **Shared component change.** `frontend/src/components/ui/button.tsx` now actually draws the focus ring on every button (it was invisible before), and the ring is ink on the primary variant. This changes the look of all buttons on keyboard focus.
7. Follow-ups:
   - `CLAUDE.md` line 83 still says `login.py` is "shared by the Jinja `/login` and `/api/auth`", which is now stale.
   - Consider an nginx `limit_req` on `/api/auth/login`, which is now the only way to sign in. This is not a regression.
   - The grey gloss on `frontend/public/logo_ingse.png` is part of the artwork, and there is no clean source for it.
