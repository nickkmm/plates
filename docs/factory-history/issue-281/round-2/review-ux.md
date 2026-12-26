VERDICT: PASS

## Summary
- Round 1's finding is fixed: an open temporary password box is never replaced.
- *Reenviar invitación* is hidden while that box is open, and a resend already on its way shows its result after *Listo*. A Vitest case covers both.
- Switching between invitation and temporary password now clears the earlier error banner.
- The invitation, resend, set-password and reset flows still have visible labels, validation on blur, a next step in each error, and focus on each result heading.

## Findings
None.

## Notes
- Judged from the code. The API flows didn't change in this round, so round 1's live checks on port 6001 were not repeated.
- If staff press *Reenviar invitación* and start typing another user before it answers, the invitation box replaces the form and the typed values are lost. The wait is short and nothing already saved is lost.
- For the person who merges: portal users created earlier with a plain username can't recover a password by email, and an administrator can no longer set one in `/users`. The spec asks for this. The way out is to turn the user off and invite the person by email.
