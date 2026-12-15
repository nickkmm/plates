VERDICT: PASS

## Summary
- Adds `app/shared/email.py` (SMTP sender on stdlib `smtplib`, a recording fake and a lazy factory), the conftest guard and fixture, tests and docs. No caller, route or endpoint is added.
- TLS is always on: `SMTP_SSL` on 465, otherwise `starttls(context=ssl.create_default_context())` before `login`, so credentials never go over plaintext and the certificate is verified.
- The password and bodies (future tokens) stay out of log records and `EmailError` messages. A CR/LF header becomes `EmailError` before any connection, which blocks header injection.
- Tests cannot reach a real server: conftest drops the five SMTP variables after loading `.env`, and an autouse fixture swaps in the fake. No secrets committed (`.env.example` values are empty). No new dependency.

## Findings
None.

## Notes
- app/shared/email.py:117 and :119: as the spec requires, both the success INFO record and the failure WARNING record include the recipient address. Once the invitation and reset flows call this, those addresses belong to customers. That is personal data under Ley 1581, and the project rule keeps emails out of logs and Sentry. `sentry_sdk.init` (app/web/app.py:116) uses the default LoggingIntegration, which records INFO and WARNING logs as breadcrumbs, so an address would ride along on any later error event in the same request. Nothing sends email yet, so this isn't blocking. Before a caller is wired in, mask the recipient (for example `n***@domain`) or log a user/customer id instead.
- `raise EmailError(...) from exc` keeps the original exception as `__cause__`. For the CR/LF `ValueError`, the chained message can include the offending header value (recipient or subject) in a Sentry stack trace. It never includes the password or the body. This is fine for now; keep it in mind with the note above.
- `send_message` takes its recipients from the `To` header, so a comma-separated `to` would reach several addresses. Future callers should pass one validated address (for example, the stored customer email), never raw request input.
- The future invitation and reset endpoints will need a rate limit so they can't be used to spam, as the project's login rate-limit decision does. That is out of scope here.
