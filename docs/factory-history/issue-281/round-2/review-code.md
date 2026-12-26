VERDICT: PASS

## Summary
- Round 2 changes only what the reviews raised: separate state for the temporary password and the invitation, a malformed address wrapped in `EmailError`, and the old error banner cleared on a mode switch.
- Requirements 1 to 13 of spec.md are still met; the rest of the branch is unchanged since round 1.
- The new behaviour has tests (`frontend/test/portal-access.test.tsx`, `tests/core/test_email.py`), and no existing test was weakened.
- `docs/FRONTEND.md` and `docs/DOMAINS.md` describe the new behaviour.

## Findings
None.

## Notes
- Both code notes from round 1 that needed a change are fixed. `a@[b.co` does raise `AttributeError` in Python's `EmailMessage` (confirmed by running it), and `app/shared/email.py` now catches it before connecting.
- `normalize_email` still accepts a few strings that aren't exactly one address: for `a@b.co,` the username keeps the comma while the email goes to `a@b.co`. The form's `z.email()` is the main guard. A stricter shared rule is a separate issue.
- `docs/DOMAINS.md` says of `refresh_tokens.revoke_user` "Nothing calls it yet". That was already wrong before this branch.
