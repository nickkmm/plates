VERDICT: PASS

## Summary
- Front end only: the *Acceso al portal* section in the customer panel, the forced `/account/password` page, the `/portal` placeholder and home redirects. No change to `app/`, `openapi.json`, migrations or dependencies.
- Authorization stays on the server: `/api/customers/{id}/users` needs `customers.manage`, and staff endpoints answer 403 `password_change_required` / `portal_user`. The new client guards (`useHomeGuard`, `<Can>`) only shape the UX and make no staff requests for blocked users.
- The temporary password lives only in the `PortalAccess` component state. The create mutation uses `gcTime: 0` and is reset on success, and the query key and list response never hold a password.
- No secrets, `.env`, data files or new packages are committed. The e2e credentials are in-memory stubs.

## Findings
None.

## Notes
- `frontend/src/features/customers/components/portal-user-form.tsx`: *Contraseña temporal* is a plain text input (`autoComplete="off"`). That is fine for a staff-chosen temporary credential that has to be handed over, and the user must change it at first login.
- `frontend/src/app/(account)/*/error.tsx` calls `console.error(error)` on render errors in the browser only. This follows the existing error boundaries and holds no form values.
- After a failed create, the password stays in the mutation's `variables` while the panel is open. It is dropped when the panel unmounts (`gcTime: 0`) and is never persisted, so the risk is low.
- `toaster.tsx` now has `pointer-events-auto`, and `SidePanel` ignores outside clicks on toasts. This is a UI change only, with no security impact.
- `frontend/AGENTS.md`: the block that `next dev` generates is committed. It is harmless text.
