DECISION: ACCEPT
RISK: low
SURFACES: ui
RESCOPED: no

## Summary
- The Next.js login form already draws its own show/hide password button (an eye icon inside the field).
- The second eye is almost certainly the browser's own reveal button. Microsoft Edge (and IE) adds one to every `type="password"` field as soon as you type, and nothing in `frontend/` hides it.
- Accepted as a small, front-end-only fix: hide the browser's built-in reveal control so only our button shows.

## Scope
- On the login screen (`/login` in the Next.js front end), typing in the "Contraseña" field shows exactly one show/hide button: the existing one ("Mostrar contraseña" / "Ocultar contraseña").
- Hide the browser's built-in password reveal control (Edge's `::-ms-reveal`, and its `::-ms-clear` companion) on password inputs that have our own toggle. It's fine to apply this app-wide, since every Next.js password field that gets a toggle should behave the same.
- The existing toggle keeps working as it does now: it switches between hidden and visible text, keeps its Spanish aria-labels and `aria-pressed`, and stays reachable with the keyboard.
- Add a test that covers what can be checked in jsdom (for example, that the form renders exactly one toggle button). The CSS rule itself can only be checked by eye in Edge.
- Left out: the legacy Jinja password fields in `app/web/templates/user_form.html` have no custom toggle, so Edge's native button is the only one there and that page is not affected. Password-manager icons (from extensions such as LastPass or Bitwarden) are outside the app's control.

## Why
`frontend/src/features/auth/components/login-form.tsx` renders a password `Input` with an absolutely positioned eye button (`EyeIcon`/`EyeOffIcon`). A search of `frontend/` finds no `::-ms-reveal` rule, so on Windows with Edge the native reveal button appears next to ours once text is typed, which matches the report. The fix is a contained style change with no data, auth logic or API impact.
