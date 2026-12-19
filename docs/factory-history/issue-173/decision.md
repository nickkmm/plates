ESCALATE

## Summary
- Front-end-only first slice of #173: the *Acceso al portal* section in the customer panel (list, *Crear usuario* with a temporary password shown once, *Desactivar*/*Activar* with *Deshacer*), the forced `/account/password` page, and a `/portal` placeholder.
- The session now carries `mustChangePassword` and `customer`. A `homePath` helper and a `useHomeGuard` hook keep portal users and users with a pending password change out of the staff shell.
- Gate round 1: `GATE: PASS`, and all four reviews (code, security, UI, UX) are `VERDICT: PASS` with no findings.
- No change to `app/`, `openapi.json`, the generated client, migrations, dependencies or deploy config. Invitations and password reset are left out on purpose: they have no backend yet.
- Escalated because the change touches identity, sessions and route access (where signed-in users may go). A person must check this before merging.

## Why
Every acceptance criterion in the spec has convincing evidence, the gate and reviews are clean, and the change stays inside intake's Scope. It still changes how sessions are read and where signed-in users are routed (the forced password change and keeping portal users out of staff screens). That is access/identity, and this project says a person must check login, sessions and route permissions before merging. The server still enforces every permission (403 `password_change_required` / `portal_user`), so the client guards only shape the UX.

## Acceptance criteria
1. Playwright `e2e/portal-access.spec.ts` (create, forced change blocks `/`, `/customers`, `/portal`, lands on `/portal`, axe light/dark): met. build.md reports 6 passed.
2. lint, typecheck, Vitest (with the requirement 20 tests), gen:api:check, build: met. build.md reports all pass. `boundaries.test.ts` timed out once under load and passed when run alone (4/4).
3. No backend or contract change: met. I checked it myself: `git diff --stat origin/main...HEAD -- openapi.json frontend/src/lib/api/schema.d.ts app/ docker-compose.yml web.Dockerfile init.sql .github frontend/package.json frontend/package-lock.json` is empty.
4. Section only with `customers.manage`, no `/users` request without it: met. It is inside `<Can>`, and a component test checks that no request is made.
5. Ineligible customer shows the exact message and the fix button, focus moves to the field, saving makes the form appear: met. Component tests cover it. I checked that `PORTAL_TYPES` and the check order in `frontend/src/features/customers/schemas.ts` match `app/customers/service.py`.
6. Password shown once, gone after *Listo* or after closing the panel, never in storage or query keys: met. Unit and e2e tests cover it. I ran `rg temporary_password frontend/src` myself: it appears only in the schema, the form and the `PortalAccess` container state.
7. `username_exists` under *Usuario*, and a 9-character password refused on blur: met (unit tests).
8. *Desactivar* then *Deshacer*: met (unit and e2e tests).
9. Portal user lands on `/portal`, and `/orders` ends on `/portal` with no sidebar: met (shell test and e2e). I read `homePath`, `useHomeGuard` and the `AppShell` diff: the shell renders only its skeleton until the user's home is `/`.
10. Staff with a pending change go to `/account/password` and then `/`. Staff who open `/portal` or `/account/password` end on `/`: met (shell test, account-password test, e2e).
11. Wrong current password shown under its field, mismatched confirmation caught on the client: met (unit and e2e tests).
12. Storybook stories and the docs updates in `docs/FRONTEND.md` and `docs/CUSTOMER_PORTAL.md`: met (in the diff).

## For the human
Recommendation: don't merge yet

The code looks correct and complete for the slice. Every check passes, and I found nothing wrong. It touches login, sessions and route access, so this project wants you to check it yourself before merging (merging deploys to production). Please check:

1. **Routing by session, on the local stack.** Sign in as a staff user (lands on `/`). Sign in as a portal user created from the panel: you should be forced to `/account/password`, sent back there from `/`, `/customers` and `/portal`, and land on `/portal` after the change, with no staff sidebar ever painting. Then open `/orders` as that portal user: it should end on `/portal`. Files: `frontend/src/lib/auth/home-path.ts`, `frontend/src/lib/auth/use-home-guard.ts`, `frontend/src/lib/auth/session-provider.tsx`, `frontend/src/features/shell/components/app-shell.tsx`.
2. **The temporary password.** It should show once and be gone after *Listo* or after closing the panel. File: `frontend/src/features/customers/components/portal-access.tsx`.
3. **Copy decisions in the spec Assumptions (product wording, your call):** the `/portal` placeholder line ("Pronto podrás armar y enviar tus pedidos desde aquí."), *Desactivar* with no confirmation (only *Deshacer*), and `/account/password` offering no voluntary change.
4. **Shared UI change outside the feature:** `frontend/src/components/toaster.tsx` and `frontend/src/components/side-panel.tsx`. Toasts now take pointer events, and a click on a toast no longer closes a side panel. Check that this doesn't change other panels.
5. **Minor:** the UI review says the *Listo* button in dark mode is the weakest contrast on the credentials box and asks for a 4.5:1 check. `frontend/AGENTS.md` gets the block `next dev` generates, which is harmless.

Left for a follow-up issue: invitations, `/invitation/[token]`, password reset, and *¿Olvidaste tu contraseña?* (the issue's acceptance criteria 1 and 3).
