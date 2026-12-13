STATUS: READY

# Build: Hide the browser's own reveal button on password fields

## Summary
- One CSS rule in `frontend/src/styles/globals.css` (inside `@layer base`) hides Edge's `::-ms-reveal` and `::-ms-clear` on every password input, so `/login` shows only our toggle.
- The toggle in `login-form.tsx` is unchanged.
- New tests: a single-toggle test in `login.test.tsx`, and `global-styles.test.ts`, which guards the CSS rule.
- `docs/FRONTEND.md` login section documents the rule. Draft PR #231.

## Design plan (frontend-design)
- Page pattern: **form** page (the login screen), layout kept as it is. This change adds no element and removes only the browser's native chrome.
- End state, matching the spec's 21st.dev references (Origin UI "Input", mahmoudilyan "Input", vamsiy78 and UI Layouts "Password Input"): one muted eye button at the right edge of the field, and no second native control.
- No change to tokens, type, spacing, motion or copy.

## Changes
- `frontend/src/styles/globals.css`: `input[type="password"]::-ms-reveal, input[type="password"]::-ms-clear { display: none; }` in `@layer base`, with a one-line comment.
- `frontend/test/global-styles.test.ts` (new, node environment): reads `globals.css` with `node:fs` and asserts that a rule whose selector holds `input[type="password"]::-ms-reveal` (and `::-ms-clear`) sets `display: none`.
- `frontend/test/login.test.tsx`: new test "draws a single reveal toggle after typing a password". After `fill()`, the form has exactly one "Mostrar/Ocultar contraseña" button, and its buttons are exactly [toggle, "Entrar"], before and after clicking the toggle. Imports `within`.
- `docs/FRONTEND.md`: a login screen bullet says the browser's own reveal button (`::-ms-reveal`, `::-ms-clear`) is hidden in `src/styles/globals.css`.

## Acceptance criteria
1. [x] globals.css has both selectors with `display: none`: lines 222-226 (rule at 223-225) of `frontend/src/styles/globals.css` (the rule in the `@layer base` block).
2. [x] `npm run test -- --run test/login.test.tsx test/global-styles.test.ts`: 2 files, 18 tests passed, including the new single-toggle test.
3. [x] The stylesheet test passes. With the `input[type="password"]::-ms-reveal,` line removed locally, `npm run test -- --run test/global-styles.test.ts` fails ("hides the browser's ::-ms-reveal button": expected undefined to be defined). The file was then restored.
4. [x] "shows and hides the password with the toggle" is unchanged and passes (part of the 18 above).
5. [x] `docs/FRONTEND.md`, Login screen section, mentions `::-ms-reveal`.
6. [ ] Manual check in Edge, **left to the human reviewer**: `agent-browser` is not installed on this machine, and headless Edge (`msedge --headless --screenshot`) can't type into the field, which is what makes Edge draw its reveal button. Headless Edge screenshots of `/login` (`next dev -p 5470`) at 375 and 1280 px show the page as before: one eye toggle in the empty password field, layout unchanged. Please open `/login` in Edge, type a password, and confirm one eye shows and that it toggles and is reachable with Tab.
7. [x] `git diff --stat origin/main` lists only `docs/FRONTEND.md`, `frontend/src/styles/globals.css`, `frontend/test/global-styles.test.ts` and `frontend/test/login.test.tsx`. Nothing under `app/`, `openapi.json` or `frontend/src/lib/api/` changed.

## UX audit (short, by hand, against the touched skills)
The change hides two native controls and adds nothing, so I checked only the skills it touches:
- keyboard: PASS. The toggle keeps `type="button"`, its focus outline and its tab stop. Edge's native reveal was an extra control with no label of ours.
- labels / verbs: PASS. Labels and `aria-label`s are unchanged ("Contraseña", "Mostrar contraseña"/"Ocultar contraseña", "Entrar").
- viewports: PASS. No layout change. The 375 px headless shot is clipped only because headless Edge has a minimum window width, not because of this change.
- surfaces, motion, loaders, empty-states, errors, forms: not applicable (nothing changed).
No hard-rule fails.

## Validation
- `npm run test -- --run test/login.test.tsx test/global-styles.test.ts`: pass (18/18).
- Mutation check (removed the `::-ms-reveal` selector): the stylesheet test fails as expected. Restored.
- `npm run typecheck`: pass.
- `npx eslint test/login.test.tsx test/global-styles.test.ts`: pass.
- No Python changed, so `gate --quick` was not needed.
- `next dev` rewrote `frontend/AGENTS.md` (an upgrade-reminder block). I reverted it as out of scope, so the tree is clean.

## Log
### Round 1
- Implemented the spec: CSS rule, two tests, docs sentence. Committed a6ec3e0, pushed, and opened draft PR https://github.com/nickkmm/plates/pull/231.
- Left the "Generated with Claude Code" line out of the PR body, because CLAUDE.md forbids AI-attribution lines.
- I never called `mcp__21st__check` in this job (as the coordinator asked) and used no 21st tools: the spec already listed the references.
