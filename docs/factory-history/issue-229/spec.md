# Hide the browser's own reveal button on password fields

> Issue #229: Fix the duplicated show-password button on the login screen

## Summary
- On `/login`, typing a password in Microsoft Edge shows two eye buttons: our toggle and Edge's built-in reveal control (`::-ms-reveal`).
- Fix: one CSS rule in `frontend/src/styles/globals.css` hides `::-ms-reveal` and `::-ms-clear` on password inputs app-wide.
- The existing toggle ("Mostrar contraseña" / "Ocultar contraseña") is unchanged.
- New tests: the form renders exactly one toggle after typing, and the stylesheet contains the rule.
- Out of scope: legacy Jinja password fields and password-manager extension icons.

## Context
- `frontend/src/features/auth/components/login-form.tsx` renders the "Contraseña" `Input` (`frontend/src/components/ui/input.tsx`, a plain `<input>` with `data-slot="input"`) inside a `relative` wrapper. An absolutely positioned `<button type="button">` with `aria-label` "Mostrar contraseña"/"Ocultar contraseña", `aria-pressed` and `EyeIcon`/`EyeOffIcon` (lucide) switches the input between `type="password"` and `type="text"`. This button is the only reveal control the app draws.
- Edge (Chromium) and IE draw their own reveal button (pseudo-element `::-ms-reveal`) and a clear button (`::-ms-clear`) inside any non-empty `type="password"` field. Nothing in `frontend/` hides them (`rg "ms-reveal" frontend/src` finds nothing), so Edge users see two eyes once they type. This matches the report.
- Global styles live in `frontend/src/styles/globals.css` (imported by `frontend/src/app/layout.tsx`); it has an `@layer base { ... }` block (around line 204) with element-level rules (`*`, `body`, `html`, headings). That block is the place for the new rule.
- Tests: Vitest + Testing Library in jsdom, `frontend/vitest.config.ts` includes `frontend/test/**/*.test.{ts,tsx}`. `frontend/test/login.test.tsx` already covers the toggle ("shows and hides the password with the toggle", around line 100) with a `fill(username, password)` helper. jsdom does not render browser pseudo-elements, so the CSS itself can only be checked by eye in Edge.
- Docs: `docs/FRONTEND.md`, the login screen section (around lines 560 to 570), describes "a show/hide toggle in the password field".
- The Jinja `app/web/templates/user_form.html` password fields have no custom toggle; they are not touched (intake).
- Design workflow (`docs/FRONTEND.md`, "Design workflow"): 21st.dev references for a password field with a single in-field reveal control; all show one eye icon at the right edge of the field, which is the end state required here:
  - Origin UI "Input" (show/hide password input), https://21st.dev/@originui/components/input: reference for one trailing eye button inside the field, the layout ours already has.
  - "Input" password-toggle by mahmoudilyan, https://21st.dev/@mahmoudilyan/components/input: reference for a toggle that is the only control at the field's end.
  - "Password Input" by vamsiy78, https://21st.dev/@vamsiy78/components/password-input: reference for the single eye in a filled (typed) password field, the state where Edge adds its own.
  - "Password Input" by UI Layouts, https://21st.dev/@uilayout.contact/components/password-input: reference for keeping the toggle's icon muted and right-aligned with no extra native chrome.

## Requirements
1. `frontend/src/styles/globals.css` hides the browser's built-in password reveal and clear controls: inside the existing `@layer base` block, a rule for `input[type="password"]::-ms-reveal` and `input[type="password"]::-ms-clear` with `display: none`. It applies app-wide; no per-component class or new prop.
2. `frontend/src/features/auth/components/login-form.tsx` keeps its toggle exactly as it is: same Spanish `aria-label`s, `aria-pressed`, `type="button"`, icons, focus outline, keyboard reachability. No change to that file is needed; if the builder changes it, the behaviour must be identical.
3. `frontend/test/login.test.tsx` gets a test that types a password and asserts the form has exactly one button whose accessible name is "Mostrar contraseña" or "Ocultar contraseña" (before and after clicking it), and that the only buttons in the form are that toggle and "Entrar".
4. A Vitest test (in `frontend/test/login.test.tsx` or a new `frontend/test/global-styles.test.ts`) reads `frontend/src/styles/globals.css` from disk (`node:fs`) and asserts it contains a rule that sets `display: none` for `input[type="password"]::-ms-reveal` (and `::-ms-clear`), so the fix cannot be removed silently.
5. `docs/FRONTEND.md`, login screen section: one sentence saying the browser's own reveal button (Edge's `::-ms-reveal`) is hidden in `globals.css` so the field shows only our toggle.
6. Page pattern: the login screen is a **form** page (`page-patterns`); this change keeps its existing layout and adds no element.

## Acceptance criteria
1. `frontend/src/styles/globals.css` contains `input[type="password"]::-ms-reveal` and `input[type="password"]::-ms-clear` with `display: none`. Check: `rg -n "ms-reveal|ms-clear" -A2 frontend/src/styles/globals.css`.
2. `cd frontend && npm run test -- --run test/login.test.tsx` passes, including the new single-toggle test (exactly one "Mostrar contraseña"/"Ocultar contraseña" button after typing a password, before and after clicking).
3. The stylesheet test from Requirement 4 passes, and fails if the `::-ms-reveal` rule is deleted from `globals.css` (check by temporarily removing it locally).
4. The existing test "shows and hides the password with the toggle" in `frontend/test/login.test.tsx` still passes unchanged: the toggle switches `type` between `password` and `text` and flips `aria-pressed` and its label.
5. `docs/FRONTEND.md` login screen section mentions that the native reveal button is hidden. Check: `rg -n "ms-reveal" docs/FRONTEND.md`.
6. Manual (Edge on Windows): run the front end, open `/login`, type in "Contraseña": exactly one eye button shows; clicking it reveals and hides the text; Tab reaches it. In Chrome or Firefox the field looks as before.
7. `git diff --stat origin/main` shows no change under `app/` (including `app/web/templates/user_form.html`), `openapi.json` or `frontend/src/lib/api/`.

## Out of scope
- The Jinja password fields in `app/web/templates/user_form.html` (no custom toggle there, so Edge's button is the only one) and any other Flask template.
- Password-manager extension icons (LastPass, Bitwarden, 1Password) and Chrome/Safari autofill key icons: outside the app's control.
- Extracting a reusable `PasswordInput` component, restyling the toggle, changing its icons, labels or copy, or touching the `Input` primitive.
- Any change to login logic, validation, the auth API, `openapi.json` or the generated client.
- Browser end-to-end (Playwright) tests for this rule.

## Assumptions
- The second eye is Edge's native `::-ms-reveal` button: it is the only known source that appears only after typing, and nothing else in the form draws a button (intake reached the same conclusion).
- The rule goes in `globals.css` and is global rather than scoped to the login form: intake allowed app-wide, and every future password field with our toggle needs the same rule.
- Hiding `::-ms-clear` on password fields too: intake named it as the companion control; it is the Edge "x" that sits in the same spot as our toggle.
- A file-content test is the practical guard for the CSS, since jsdom does not render vendor pseudo-elements.
