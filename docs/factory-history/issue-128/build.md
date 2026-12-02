STATUS: READY

# Build: Next.js login page served at /login

## Summary
- Builds the `/login` screen in Next.js and signs in through `POST /api/auth/login`, with a full navigation to the safe `next`, or to `/`. `/login` is routed to Next by `deploy/nginx/routes/login.conf`, and Flask's login page is gone.
- Round 2 redesigns the screen after feedback-1 and the owner's later rules. The panel is `ink-800` in both themes, and its yellow diagonal stripes, fading toward the bottom, are the one bold element. A small logo sits top-left, and the red slogan with "Señalización vial en Palmira desde 1987." sits at the bottom-left. A 1px yellow divider separates the panel from the form.
- The form has the h1 and one muted subtitle, a show/hide password toggle, the button "Entrar" and the restored help line. At 375 px the panel is a compact striped header with the form right below it.
- A UX audit (ux-audit skill) was run. Its fixes: blur-first validation, weights of 600 at most, line heights, a 2/5 panel width, recovery copy on the 401 banner, and visible focus rings. The shared `Button` ring was never drawn before; it is fixed, and its spinner stops under reduced motion.
- Draft PR: https://github.com/nickkmm/plates/pull/211. Screenshots: C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-1280-light.png, C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-1280-dark.png, C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-375-light.png, C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-375-dark.png

## Changes
### Round 2 (redesign and UX audit)
- `frontend/src/styles/globals.css`: new tokens `--brand-panel-muted` (`#A3A3A3`, 6.9:1 on `ink-800`) and `--hazard-stripe` (yellow at 6%). New utility `bg-hazard-stripes`: the prototype's `repeating-linear-gradient(-45deg, ...)`, masked to fade toward the bottom. There is no `#0B0B0B`, no panel token override in dark mode, and no glow.
- `brand-panel.tsx`: the panel is `bg-ink-800`, `relative isolate`, with an `aria-hidden` stripes layer, and it is `md:w-2/5`. On wide screens it is a column with `justify-between`: the logo (64px tall) at the top, then the slogan (30px, semibold) and the bottom line at the bottom-left. On narrow screens it is a row header with a 48px logo and the slogan at 20px, and the bottom line is hidden. It has a new `footer` prop, set to "Señalización vial en Palmira desde 1987." (no middle dots).
- `login-layout.tsx`: a 1px `bg-brand-yellow` divider, the h1 with `leading-tight`, and one muted subtitle "Ingresa con tu usuario del sistema." with no eyebrow. The form is top-aligned on mobile.
- `login-form.tsx`:
  - `mode: "onTouched"`: a field is validated on its first blur, then on every keystroke.
  - The show/hide toggle: lucide `EyeIcon`/`EyeOffIcon`, `type="button"`, `aria-label` "Mostrar contraseña"/"Ocultar contraseña", `aria-pressed`, 44x44, and an ink focus outline.
  - The button reads "Entrar", and the help line is back below it.
  - `gap-6`, and `leading-normal` on the text-sm paragraphs.
- `schemas.ts` and `login-screen.tsx`: a 401 shows `WRONG_CREDENTIALS_MESSAGE`, "Usuario o contraseña incorrectos. Revísalos e inténtalo de nuevo.". This is the API sentence plus what to do (docs/FRONTEND.md writing rule 6). Other errors are unchanged.
- `frontend/src/components/ui/button.tsx` (shared):
  - Adds `focus-visible:outline-solid`. The `outline-none` base set the outline style to `none`, so no button ever showed its focus ring.
  - The primary variant uses `focus-visible:outline-foreground`, because a yellow ring vanishes against the yellow fill.
  - The spinner gets `motion-reduce:animate-none`.
- `frontend/test/login.test.tsx`: the label is now "Entrar", and the 401 test expects the new copy. There are new tests for the bottom line, subtitle and help text, the toggle, and blur-first validation (no error while typing, an error on blur, cleared on the next keystroke).
- Stories: `BrandPanel` gets the `footer` arg. `LoginForm` uses the new label and `WRONG_CREDENTIALS_MESSAGE`, and gets a new `PasswordShown` story.
- `frontend/e2e/login.spec.ts`: the "Entrar" label, `getByLabel("Contraseña", { exact: true })`, and `toContainText` for the 401 banner.
- `docs/FRONTEND.md`: the new tokens, the login panel and form, validation timing, the focus rings, and a note on the logo.
- Logo (`frontend/public/logo_ingse.png`): I checked it pixel by pixel. The grey band on the left of the shield is a gloss drawn into the artwork, not an export fringe; the prototype uses the same file, and there is no clean or vector source. At 64px it renders clean, so the file is unchanged and **flagged**.

### Round 1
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
3. [x] `npm run test -- --run`: 119 passed, including the 15 tests in `test/login.test.tsx`. They cover the empty-submit field errors with no request, the 401 banner, the network banner, the disabled button and a double submit sending one request, `assign` to `/records` and to `/` (for `//evil.com` and for no `next`), `replace` when authenticated, and the banner clearing on the next submit.
4. [x] Round 2: I took screenshots of `next start` on port 5430 at 1280 and 375 px, in light and dark: C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-1280-light.png, C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-1280-dark.png, C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-375-light.png, C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-375-dark.png. They show the striped panel, the small logo, the red slogan and the bottom line, the subtitle, the eye toggle, "Entrar" and the help line. `scrollWidth` equals `clientWidth` at both widths. The spec's button label "Iniciar sesión" is superseded by feedback-1 ("Entrar"); "Iniciar sesión" stays as the heading and title. Round 1: I ran `next dev` on port 5430 and drove it with a Playwright script, because the `agent-browser` CLI is not installed here. The page showed:
   - the dark panel with the logo and the red slogan;
   - the title "Iniciar sesión", with focus in `autocomplete=username`;
   - Contraseña and the yellow "Iniciar sesión" button;
   - "Escribe tu usuario." and "Escribe tu contraseña." after pressing Enter with empty fields.
   
   Screenshots in light and dark are readable. At 360 px the panel stacks above the form and `scrollWidth` is 360.
5. [x] `npm run build-storybook && npm run storybook:a11y`: 203 passed in round 2, including `Features/Auth/BrandPanel` (Default, Narrow) and `Features/Auth/LoginForm` (Default, Field Errors, Submitting, Wrong Credentials, Network Error, Password Shown, Long Username, Full Screen) in light and dark.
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
11. [x] PR #211 (body updated in round 2 for the redesign, the "Entrar" parity and the new counts) has a "Review checklist" with 6 numbered points, each saying how it was verified, an improvements list with reasons, and "Parity with today".

## UX audit (round 2)
Scope: the `/login` screen (`frontend/src/features/auth/**`, `frontend/src/styles/globals.css`, and the shared `frontend/src/components/ui/button.tsx` as used there).
Profile: `.ux-profile.md` in the main checkout (custom INGSE profile, WCAG AA, Spanish copy; `docs/FRONTEND.md` wins).
Install root: `.claude/skills/` in the main checkout. The skills were read as files and not copied into the branch.

### Hard gate
1. Banned anti-aesthetics: **pass**. There is no glass, no gradient wash, no glow, no tinted near-black (`#0B0B0B` removed), no middle-dot meta string, no eyebrow and no "→". The only gradient is the profile's signature stripes, masked to fade. The only icon in an input is the password toggle, which the profile allows.
2. Modal where a slide-over or inline edit was required: **n/a** (no overlays).
3. Single-field rename in a reserved box: **n/a**.
4. Destructive actions confirmed: **n/a**.
5. Copy verb-first, no blame: **pass**. The copy is "Entrar", "Escribe tu usuario.", "Escribe tu contraseña.", and "Usuario o contraseña incorrectos. Revísalos e inténtalo de nuevo." (fixed: it had no recovery step).
6. Validation on blur, cleared on edit: **pass after fix**. Before, RHF validated on submit only; it now uses `mode: "onTouched"`. In the browser, typing then deleting showed no error (count 0), Tab away showed "Escribe tu usuario." (1), and one keystroke cleared it (0). A Vitest test covers the same. Screenshot: C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-audit-blur-error.png.
7. Motion tokens and reduced motion: **pass after fix**. The only motion is the button spinner and color transitions. With `reducedMotion: "reduce"`, the spinner's computed `animation-name` is now `none`, and the busy state is still `aria-busy="true"` with the label "Iniciando sesión…".
8. Page pattern: **pass, with a documented deviation**. This is Pattern 3, Form (auth): one task, no app chrome, the form in a narrow column (`max-w-sm`), and one primary action. The catalog's "centered card" is replaced by the owner-mandated split brand panel (feedback-1, docs/FRONTEND.md). "Required marked" is not shown because both fields are required. "Warn on dirty navigate" is n/a for a login.
9. Overflow at 375 px, collapsed chrome, hit targets: **pass**. `scrollWidth`/`clientWidth` were 375/375 and 1280/1280. The panel collapses to a header at 375 px. Measured sizes: inputs 343x44 (375) and 384x44 (1280), the toggle 44x44, and "Entrar" 343x44 and 384x44.
10. Visual finish: **pass**, from the screenshots. Form values are 16 px at 375 and 14 px at 1280, nothing is at meta size, and there are no lists or tables.

### Visual
- Screenshots (375 / 1280, light and dark): C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-1280-light.png, C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-1280-dark.png, C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-375-light.png, C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-375-dark.png
- Focus states: C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-audit-toggle-focus-light.png, C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-audit-toggle-focus-dark.png, C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-audit-button-focus-light.png, C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/round2-audit-button-focus-dark.png
- 60-30-10 estimate at 1280: canvas about 58%, structural (the brand panel) about 40%, accent (yellow) 1.6% by pixel count, and the red slogan 0.2%. At 375: canvas about 88%, structural (the header) about 10%, yellow 4.7%. The panel was narrowed from 1/2 to 2/5 to get closer to 60/30. The owner's split design keeps the structural share above 30% on wide screens: this is an accepted deviation.
- Glyph and paint issues: none. The grey gloss on the logo's left edge is part of the artwork (see Changes).

### Domain skills
| Skill | Result | Evidence or reason |
|---|---|---|
| anti-slop | pass | The only icon in an input is the functional toggle. No rainbow CTA, no blur, no cartoon, no pills. |
| colour-palette | pass (with an accepted deviation) | One accent hue (yellow) for the CTA, divider and focus. The red is the slogan only (profile). There are no shadows or glows. For 60-30-10, see Visual. There is no list, table or board. |
| typography | pass after fix | Measured weights are 400, 500 and 600: the slogan was `font-bold` (700) and is now 600. The h1 is 24/30 (1.25, was 1.33, now `leading-tight`). The subtitle, help line and errors are 14/21 (1.5, was 1.43, now `leading-normal`). The slogan is 30/37.5 (1.25). The smallest text is 14 px. |
| spacing | pass after fix | The form gap was `gap-5` (20 px) and is now `gap-6` (24 px). Other gaps are 4, 8, 12, 16, 24, 32 and 40 px. Prose is capped by `max-w-sm` (384 px). |
| viewports | pass | There is no overflow at 375 or 1280, and hit targets are at least 44. The `md` breakpoint is the only one used. No action is hover-only. |
| forms | pass after fix | Blur-first validation (see gate 6). Two fields with autocomplete `username` and `current-password`. Submit stays clickable while idle. It is disabled only while the request runs, as `loaders` allows and the spec requires (one request on a double submit). |
| labels | pass | Usuario and Contraseña are visible `<label for>` labels, and there are no placeholders. |
| errors | pass after fix | The 401 banner now says what to do. The network message ("No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.") and the unexpected-error message already did. No raw codes are shown. |
| verbs | pass | "Entrar" (imperative, sentence case, as the profile's own example). The toggle's labels are "Mostrar contraseña" and "Ocultar contraseña". |
| keyboard | pass after fix | Tab order is Usuario, Contraseña, the toggle, then Entrar. Space on the toggle set `aria-pressed=true` and `type=text`. The toggle's ink outline was invisible, because `outline-none` left the style at `none`; it is now solid 2px. The shared Button had the same bug and never showed its ring; it is now a solid 3px ring, ink on the yellow button (`rgb(20,20,20)` light, `rgb(242,242,242)` dark). |
| loaders | pass | The sign-in is a 100 ms to 1 s wait with inline feedback: the button is disabled, has `aria-busy`, and reads "Iniciando sesión…" with a spinner. `loading.tsx` uses a skeleton. A 100 ms debounce is a heuristic and is not applied. |
| reduced-motion | pass after fix | The spinner is still under `reduce` (gate 7), and the state is also given in text and `aria-busy`. |
| page-patterns | pass (with a deviation) | See gate 8. |
| motion, transitions, surfaces, empty-states, icon-buttons | n/a | There are no animations beyond the spinner, no overlays or surfaces to choose, no empty states, and no standalone icon buttons with tooltips. The toggle lives inside a field. |

### Fixes applied
- Blur-first validation (`mode: "onTouched"`), with a test.
- Slogan weight from 700 to 600, the h1 `leading-tight`, and `leading-normal` on the 14 px paragraphs.
- Form gap from 20 to 24 px.
- Panel width from 1/2 to 2/5.
- 401 copy now has a recovery step.
- Visible focus on the toggle (ink, solid). The shared Button focus ring now draws, ink on the primary button.
- The spinner is still under reduced motion.
- Earlier in this round, at the owner's request: `#0B0B0B` removed, the middle-dot line replaced, no eyebrow, and the form glow removed.

### Unproven
- The axe run of `/login` against the full proxy stack (the e2e), for the same reason as round 1. Storybook axe (203, light and dark) covers the form and panel.
- The 1px divider between the dark panel and the light form is decorative, not a UI boundary, so it is not contrast-scored.

## Validation
Round 2 (final state):
- `TEST_POSTGRES_DB=plates_test_33 bash factory/checks.sh`: passed. Pytest had 1942 passed, and the shell and factory script checks passed.
- `cd frontend && npm run lint`, `typecheck`, `test -- --run` (119 passed), `gen:api:check` and `build` (lists `○ /login`): all passed.
- `npm run build-storybook && npm run storybook:a11y`: 203 passed, in light and dark. One earlier run failed and its output was lost; three later runs, including the final one, passed 203/203.
- `grep -rn "#[0-9A-Fa-f]\{6\}\|style=" frontend/src/features/auth "frontend/src/app/(auth)"` finds nothing. `grep -rn "0B0B0B\|·" frontend/src/features/auth` finds nothing.
- I measured the page with a Playwright audit script against `next start` on port 5430 (see the UX audit), then stopped the server.

Round 1:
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

### Round 2
I resumed a session that had stopped mid-round, kept its uncommitted work, and finished it. Then I applied two later coordinator messages: the owner's design rules and the UX audit.

feedback-1.md:
1. **Stripes**: `bg-hazard-stripes` and `--hazard-stripe`. Following the 21st.dev reference, they sit on their own layer and fade toward the bottom.
2. **Logo**: 64px top-left (48px on mobile). The grey band is a gloss in the artwork with no clean source, so it is flagged and the file is unchanged.
3. **Panel layout**: a column with `justify-between`, and the slogan at 30px. The slogan and the bottom line are anchored at the bottom-left, as in the "Auth Page" reference the coordinator called closest.
4. **Help text**: restored.
5. **Button label**: "Entrar".
6. **Subtitle**: one muted line, "Ingresa con tu usuario del sistema.", with no eyebrow.
7. **Password toggle**: added, keyboard accessible, with `aria-pressed`, a test and a story.
8. **Dark separation**: the panel (`ink-800`, #1E1E1E) is lighter than the dark canvas (#121212), plus a 1px yellow divider. I first tried a 6px caution-tape edge, then replaced it with the 1px line.
9. **Mobile**: a compact striped header with the form right below it, and no gap.

Owner's design rules (coordinator message):
1. **No `#0B0B0B`**: the panel is `bg-ink-800` in both themes, and the `brand-panel` token and its dark override are removed.
2. **No middle-dot meta string**: the bottom line is now "Señalización vial en Palmira desde 1987.".
3. **No eyebrow**: the h1 plus one muted subtitle only.
4. **Keep the rest quiet**: I also removed the yellow radial glow I had added behind the form.

UX audit (coordinator message): the full report is in "UX audit" above. Every applicable hard-rule fail was fixed. The 60-30-10 split and the card layout of Pattern 3 are accepted deviations, because the owner asked for the split panel.

Other:
- The 21st.dev references were used for composition only: no packages were installed and no code was copied.
- The PR body is updated for the redesign, the "Entrar" parity, the new 401 copy, the Button focus fix, a UX audit summary and the new counts.
- The full-stack e2e has still not been run by the job.
