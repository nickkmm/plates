VERDICT: PASS

## Summary
- Round 1's finding is fixed: a reported Siigo failure no longer sends the access key, the token or a customer's document number to Sentry.
- Confirmed inside pytest, with fake credentials, a server on 127.0.0.1 and an in-memory transport: the four new tests pass with the branch's options and fail with Sentry's defaults.
- The fix covers the whole app, since `app/main.py` is the only place that starts Sentry.
- No new route, SQL or dependency, and no secret is committed.

## Findings
None.

## Notes
- Round 1, finding 1: **fixed**. `app/shared/error_reporting.py` sets `include_local_variables=False` and drops `http.query` from breadcrumbs. The tests cover a failed sign-in, a failed write, a failed customer lookup and a later unrelated error. They drop the connection instead of timing out; both failures reach the same `except` in `_exchange`, so that is equivalent.
- `SiigoError.message` and `raw` are Siigo's own text and may quote customer data. The message is the exception's text, so it would reach Sentry if a later task reports a `SiigoError`; those tasks should handle it without logging it.
- The smoke script uses whatever credentials the shell holds, with no confirmation. It is read-only, so this doesn't block.
