VERDICT: CHANGES

## Summary
- Logs and exception texts are clean: no access key, token or customer document number.
- Sentry events are not: a reported Siigo failure carries the access key or the token in clear, plus the customer's document number.
- Nothing calls the client yet, so nothing leaks today; the first caller that lets a failure reach Sentry would leak it.
- Redirects are refused, there are no new routes, SQL or dependencies, and no secret is committed.

## Findings
1. `app/siigo/client.py:115-141`, `199-207`, `252-258`, with `app/main.py:88` (`sentry_sdk.init` with default options): Sentry attaches each stack frame's local variables, and its default scrubber only checks top-level variable names, not keys inside a dict. It also records the query string of every `urllib` call as a breadcrumb.
   - **Confirmed** with sentry-sdk's default options, fake credentials, a server on 127.0.0.1 and an in-memory transport, inside pytest:
     - Timeout on `/auth`: the event holds the access key, in `body` of `_exchange` and of the `_request` stand-in.
     - Timeout on a call: the event holds the Bearer token, in `headers` of the same frames.
     - Any `find_customer` failure: the event holds the document number, in `identification`, `value`, `query` and `path`.
     - Any later event in the same scope: the document number, in the `http.query` of the `httplib` breadcrumb, even when the lookup itself didn't fail.
   - **Effect:** one unhandled or `logger.exception`-reported Siigo outage sends the credential that writes to the company books, and personal data, to a third party. It defeats the purpose of requirement 8 and the rule "never log, print or commit them". `repr=False` on the dataclasses doesn't help, because the values are unpacked into plain dicts.
   - **Fix:** in `app/main.py`, start Sentry with `include_local_variables=False` and a `before_breadcrumb` that drops `http.query`. Add a test that captures a sign-in timeout, a call timeout and a `find_customer` failure with those same options and an in-memory transport, and asserts that the access key, the token and the document number are absent from the whole event. Update the Sentry paragraph of `docs/ARCHITECTURE.md`.

## Notes
- `SiigoError.message` and `raw` are Siigo's own text and may quote customer data. Later tasks that store or show them should not log them.
- The smoke script reads real credentials from the shell with no confirmation. It is read-only, so this doesn't block.
