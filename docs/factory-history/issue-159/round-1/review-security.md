VERDICT: PASS

## Summary
- Adds `GET /api/declarations`, `GET /api/declarations/{id}` and `PATCH /api/declarations/{id}`, all behind `@permission_required("declarations.review")` only. `production.view` alone gets 403, and the tests cover it.
- The PATCH body is validated by hand against strict, extra-forbid Pydantic models. Approve, reject and notarized reuse the existing service rules, and refusals answer 409 without writing.
- The new SQL is parameterized. The stage-count query interpolates only the module's own `_STAGE_SQL` constants, and the batch order lookup uses `= ANY(%s)`.
- The PATCH stays exempt from the CSRF token but is still covered by the shared `X-Requested-With` check (tested). Every response keeps `Cache-Control: no-store`.
- Logs carry only the username, the declaration id and the decision or received flag, as the Jinja routes do. The branch adds no secrets, data files or dependencies.

## Findings
None.

## Notes
- The detail response returns the declarant's and owners' personal data (document numbers, phones, emails, addresses). That matches what the staff Jinja detail already shows to the same `declarations.review` role, and `submitter_ip` and `user_agent` are left out as the spec says.
- `reassign_card_ids` can't touch another declaration's cards: `approve_declaration` refuses ids that aren't cards of this declaration before any write (app/declarations/service.py, about line 677).
- `q` and `note` have no explicit length cap. They are bounded by the request size limit and only reach parameterized SQL, so this doesn't block. It was the same on the Jinja form already.
- The 404 check and the service call in PATCH use separate connections, so there's a small time-of-check gap. The service checks the declaration again itself, so this is harmless.
