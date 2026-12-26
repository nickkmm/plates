VERDICT: CHANGES

## Summary
- The invitation, resend, set-password and reset flows are complete, in plain Spanish, and each error says what to do next.
- Forms validate on blur, keep submit clickable, have visible labels, and move focus to the result heading.
- One problem: resending an invitation silently discards a temporary password that staff haven't copied yet.
- Judged from the code, plus API checks on port 6001. There is no browser in the factory.

## Findings
1. `frontend/src/features/customers/components/portal-access.tsx`, `inviteUserAgain` (its `onSuccess` calls `setHandout` unconditionally): while the box "Copia la contraseña ahora" is open, the list below still offers *Reenviar invitación* on any pending user. Pressing it replaces the box with the invitation box, and the temporary password is gone before *Listo*, although the box says it stays until then. Staff can't get it back: the password is stored only as a hash, `email_exists` blocks creating the user again, and `/api/users` now answers 404 for portal users. The only way out is the reset email, which needs working SMTP. Fix: never replace an open password box. For example, don't offer *Reenviar invitación* while `handout?.kind === "password"`, and cover a resend already in flight when the password box opens. Add a Vitest case that creates a user with a temporary password while another one is pending and checks that the password stays until *Listo*.

## Notes
- Portal users created before this change with a plain username have no way to recover a forgotten password: the reset needs an email, and requirement 10 takes them out of `/api/users`, where an administrator could set one. The local database has 3 portal users, all of them without an `@`. The spec asks for this behaviour, so it isn't a finding, but the person who merges should know. The workaround is to turn the old user off and invite the person by email.
- After *Listo*, focus isn't moved to the form. The password box already worked that way.
