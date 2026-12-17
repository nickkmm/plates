VERDICT: PASS

## Summary
- All three `/api/plates` endpoints require `duplicates.review`, the same permission as `/review`; no new role gains access.
- Writes are CSRF-safe: the blueprint is exempt from the token, but the shared `/api` check demands `X-Requested-With`.
- All SQL is parameterized, and the PATCH body is strictly typed with unknown keys refused, so no other column can be set.
- Responses are `no-store` and leave out prices, phones and ID numbers.
- No secrets, new dependencies, migrations or business data in the diff. This was a code review; I did not run the tests.

## Findings
None.

## Notes
- `app/orders/service.py` (`_edited_number`): for a plate type with no entry in `PLATE_PATTERNS`, the number has no format, length or control-character check. A NUL character would then reach Postgres, be rejected and answer a generic JSON 500. It writes nothing, leaks nothing and needs an authorized user, so it is not blocking.
- `GET /api/plates` returns the customer name (`requested_by`) of every colliding order, including orders whose plates are not flagged. `/review` shows it only for flagged plates. The spec asks for this, and it is limited to staff with `duplicates.review`.
- PATCH and DELETE work on any existing plate, flagged or not. `/review/update` and `/review/delete` already accepted any `plate_id`, so this is not a new privilege.
- Neither the API nor `/review` logs who edited or deleted a plate. This was already so on `/review`; an audit line with ids only would be a useful follow-up.
