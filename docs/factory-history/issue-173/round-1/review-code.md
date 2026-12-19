VERDICT: PASS

## Summary
- Front-end-only slice of #173: session carries mustChangePassword and customer, with a homePath helper and a useHomeGuard hook used by the staff shell and the new pages.
- New (account) route group has /account/password and /portal, with the brand frame and a shared logout hook moved to lib/auth.
- The customer panel gets an Acceso al portal section: list, create, activate and deactivate with undo, the one-time password box, and eligibility mirrored from the Python rules with the same messages and order.
- No backend or contract change. Tests (unit, component, e2e) and docs are included. I read the core code and found no bugs.

## Findings
None.

## Notes
- The temporary password lives only in container state and the create mutation uses gcTime 0, as the spec requires.
- The boundaries test timeout under load was reported by the builder and passes alone. It is not a code issue.
- frontend/AGENTS.md is committed only to keep the tree clean after next dev. It is harmless.
