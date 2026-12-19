STATUS: READY

# Build: Portal access in the customer panel, forced password change and the /portal landing

## Summary
- Customer panel gets *Acceso al portal*: list portal users, *Crear usuario* with the temporary password shown once, *Desactivar*/*Activar* with *Deshacer*, and the eligibility reason with "Editar tipo"/"Completar documento".
- New `(account)` route group outside the staff shell: forced `/account/password` and the placeholder `/portal`, in the INGSE brand frame with *Cerrar sesión*.
- `lib/auth` keeps `mustChangePassword` and `customer`; `homePath` + `useHomeGuard` send each user to their home, and the staff shell never renders for a portal user or a pending change.
- Front end only: no change to `app/`, `openapi.json` or the generated client. Draft PR #284.

## Design plan (frontend-design)
- References (from the spec): 21st API Key Manager (show-once secret box), API Key Field (monospace read-only value + copy), Manage Access Component (compact people list with a per-row action), Change Password Form v-form-6 (three fields in one quiet card), Invite Members Card (section header with a count above the list).
- Colours: tokens only. `ink-800` brand panel with hazard stripes and the `brand-yellow` divider (reused from the login), `background`/`card` surfaces, `primary` (brand yellow) only for "Cambiar contraseña" and the panel's existing "Guardar cambios"; *Crear usuario* and *Listo* use the ink default button so the panel keeps one yellow action. Status tokens for badges (success/neutral/warning).
- Type: system stack, headings 600; the credentials are the only monospace text (they are literally typed by someone else).
- Layout:
```
Panel body                          /account/password (md+)
[CustomerForm]                      | brand panel |  [Cerrar sesión] |
[Tarjetas de propiedad]             |  stripes    |  +-------------+ |
---------------------------------   |             |  | Cambia tu   | |
Acceso al portal        2 usuarios  |             |  | contraseña  | |
[Usuario][Contraseña temporal]      |             |  | 3 fields    | |
(Crear usuario)                     |  slogan     |  | [Cambiar]   | |
+ list: name [Activo]  (Desactivar)                  +-------------+
```
  Left aligned in the panel; the account card centered on the content side, like the login.
- Memorable element: the "Copia la contraseña ahora" box, the one warning-tinted surface (caution tape colour of the brand), focused when it appears, gone after *Listo*.
- Checked against the generic tells: no eyebrow labels, no middle-dot meta strings, no arrows on buttons, no identical card grid; the badges are status tokens, not decoration.

## Changes
- `frontend/src/lib/auth/session-provider.tsx`: authenticated `Session` carries `mustChangePassword` and `customer`.
- `frontend/src/lib/auth/home-path.ts` (new): `homePath`. `use-home-guard.ts` (new): `useHomeGuard(home)` with `router.replace`. `use-logout.ts`: moved from `features/shell/api/`. `index.ts`: exports.
- `frontend/src/features/shell/components/app-shell.tsx`: `useHomeGuard("/")`; skeleton and nothing else for a user who belongs elsewhere. `shell-user-menu.tsx`: imports `useLogout` from `lib/auth`.
- `frontend/src/features/declarations/api/use-pending-declaration-count.ts`: `enabled` argument (no request for a user kept out of the shell).
- `frontend/src/features/auth/`: `BrandFrame` (shared frame, now used by `LoginLayout`), `SignOutButton`, `AccountFrame` (guard + skeleton/error + frame), stories, index exports.
- `frontend/src/features/account/` (new): schema, `useChangePassword`, `PasswordInput`, `PasswordChangeForm` (+ stories), `PasswordChangeCard`, `PasswordChangeScreen`.
- `frontend/src/features/portal/` (new): `PortalHome` (+ stories), `PortalScreen`.
- `frontend/src/app/(account)/account/password/` and `(account)/portal/`: `page.tsx`, `loading.tsx`, `error.tsx`.
- `frontend/src/features/customers/`: `customerKeys.portalUsers`; hooks `usePortalUsers`, `useCreatePortalUser` (`gcTime: 0`), `useSetPortalUserActive`; schemas `PORTAL_TYPES`, messages, `portalIneligibility`, `portalUserSchema`, `placePortalUserError`, `portalUserCount`; components `PortalAccess` (container), `PortalUsersList`, `PortalUserRow`, `PortalUserForm`, `PortalCredentials`, `PortalIneligible` (+ stories); `CustomerForm` exposes `focusField` through a ref; `CustomerPanel` renders the section inside `<Can permission="customers.manage">`.
- `frontend/src/features/users/index.ts`: exports `USERNAME_PATTERN` and `PASSWORD_MIN_LENGTH` (shared rules).
- `frontend/src/components/toaster.tsx` / `side-panel.tsx`: toasts take pointer events and a click on a toast doesn't close the panel, so *Deshacer* works over the open panel.
- Tests: `test/account.test.ts`, `test/account-password.test.tsx`, `test/customers-portal-schema.test.ts`, `test/portal-access.test.tsx` (new); `test/shell.test.tsx` (redirect tests), `test/customers.test.tsx` (users route stub); `e2e/portal-access.spec.ts` (new), `e2e/customers.spec.ts` (users route stub).
- Docs: `docs/FRONTEND.md`, `docs/CUSTOMER_PORTAL.md`. `CLAUDE.md` unchanged (its `frontend/` bullet lists no screens or route groups).
- `frontend/AGENTS.md`: the block `next dev` adds, committed so the tree stays clean.

## Acceptance criteria
1. [x] `npx playwright test e2e/portal-access.spec.ts`: 6 passed (staff create + copy, forced change blocks `/`, `/customers`, `/portal`, lands on `/portal` with no staff nav, `/orders` sends back; axe clean on the section and both pages in light and dark).
2. [x] `npm run lint`, `typecheck`, `test -- --run` (62 files, 695 tests; `boundaries.test.ts` timed out once under load in the full run and passes alone, 4/4), `gen:api:check` ("schema.d.ts matches openapi.json"), `build` (routes `/account/password` and `/portal` listed): pass. Requirement 20 tests are in `account.test.ts`, `customers-portal-schema.test.ts`, `portal-access.test.tsx`, `shell.test.tsx`.
3. [x] `git diff --stat origin/main -- openapi.json frontend/src/lib/api/schema.d.ts app/`: empty.
4. [x] Section inside `<Can permission="customers.manage">`; `portal-access.test.tsx` "asks nothing about portal users without customers.manage" checks no `/users` request; e2e and screenshots show the section for a GESTOR.
5. [x] `portal-access.test.tsx`: CLIENTE shows exactly `MSG_PORTAL_TYPE` + "Editar tipo", no form, focus moves to *Tipo de cliente*; GESTOR without number shows "Completar documento", focus to *Tipo de documento*, saving the number shows *Crear usuario*.
6. [x] Password shown once with *Copiar* (e2e reads the clipboard), gone after *Listo* (unit + e2e); closing the panel unmounts the section (Sheet content), and the panel is keyed by customer id. `rg -n "temporary_password" frontend/src`: only `schemas.ts`, `portal-user-form.tsx` and `portal-access.tsx` (the container that sends the mutation and holds the credentials state; the credentials component gets it as a prop), besides the generated `schema.d.ts`; never storage or query keys.
7. [x] `username_exists` under *Usuario* (unit test, typed values kept); 9-character password refused on blur with "La contraseña debe tener al menos 10 caracteres." (unit test).
8. [x] *Desactivar* turns the badge to *Inactivo*, toast with *Deshacer* re-activates (unit + e2e).
9. [x] Portal user without pending change: shell test "sends a portal user to /portal without rendering the page or the navigation"; e2e `/orders` after the change ends on `/portal`.
10. [x] Pending change on a staff user: shell test (replace to `/account/password`, no staff request); `account-password.test.tsx` navigates to `homePath` after the change (`/portal` for a portal user, `/` for staff by the same helper); e2e "staff who open /portal or /account/password end on /".
11. [x] Wrong current password under *Contraseña actual* (unit + e2e); mismatch shows "Las contraseñas no coinciden." without a request (unit).
12. [x] Stories for every state of requirement 19 (see Changes); docs updated (requirement 22).

## UX audit
```text
# UX audit
Scope: customer panel section Acceso al portal, /account/password, /portal, BrandFrame/login frame, toaster/side panel interaction
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no banned aesthetics (tokens only, no gradients/glass; stripes only in the brand panel)
2 pass: section inline in the existing slide-over; pages are routes
3 n/a: no single-field rename
4 pass (by spec): Desactivar is reversible, no dialog, Deshacer in the toast (spec assumption); nothing is deleted
5 pass: verb + object buttons (Crear usuario, Cambiar contraseña, Editar tipo, Completar documento, Crear el primer usuario); errors don't blame
6 pass: mode onTouched (blur first, then live); errors clear on correction (unit tests)
7 pass: no new motion; Button spinner already motion-reduce
8 pass: /account/password = Pattern 3 Form (auth variant); /portal = Pattern 4 placeholder; section is not a page
9 pass: 375 px screenshots show no overflow; long usernames break-all; buttons h-11 or sm with 44 px hit area
10 pass: list framed (border, divide-y), primary content at body size, heading + count

## Visual
Screenshots (scratchpad, light/dark x 375/1280): shot-*-section.png, shot-*-panel.png, shot-*-credentials.png, shot-*-password.png, shot-*-portal.png
60-30-10: background/card ~60, ink panel + borders ~30, brand yellow only on the one primary button and the divider ~10
Glyph / paint issues: none

## Domain skills
forms | pass | onTouched, typed values kept on error, button busy only while the request runs (repo Button loading)
labels | pass | every input has a visible Label; hints under fields
errors | pass | API message under field or one banner; clipboard failure says what to do
verbs | pass | see gate 5
keyboard | pass | credentials heading focused on appear; eligibility buttons focus the field; toggles keep focus rings
viewports | pass | 375 screenshots
loaders | pass | skeletons for list and pages, inline spinner on buttons
empty-states | pass | one line + Crear el primer usuario
surfaces | pass | inline in panel; no stacked modals
motion / transitions / reduced-motion | n/a | no new motion
anti-slop / colour-palette / typography / spacing | pass | screenshots
icon-buttons | n/a | only the password toggle (existing pattern) and labelled buttons
defaults | n/a | no defaults to infer
page-patterns | pass | gate 8

## Fixes applied
- Deshacer could not be clicked over the open panel (modal pointer-events): toaster takes pointer events, SidePanel ignores outside clicks on toasts.

## Unproven
- none (interactive rows checked with Playwright)
```

## Validation
- `npm run lint`: pass. `npm run typecheck`: pass.
- `npm run test -- --run`: 694/695 in the loaded full run (boundaries test timeout), `npx vitest --run test/boundaries.test.ts`: 4/4 pass; all new and touched test files pass.
- `npm run gen:api:check`: pass. `npm run build`: pass.
- `PORT=5920 npx playwright test e2e/portal-access.spec.ts e2e/customers.spec.ts e2e/users.spec.ts e2e/login.spec.ts e2e/shell.spec.ts`: pass (one run with 5 workers saw cold-compile timeouts; portal-access got 20 s waits for the first page compile, shell's Ctrl+K test passed on rerun).
- No Python changed; `factory/checks.sh` runs in the Stop hook.

## Log
### Round 1
Built the spec: session fields, `homePath`/`useHomeGuard`, shell guard, `(account)` pages, the customer panel section, tests, e2e and docs. Found and fixed that a toast action could not be clicked over a modal SidePanel. Opened draft PR #284.
