DECISION: ACCEPT
RISK: medium
SURFACES: security
RESCOPED: no

## Summary
- Accepted as written: a small `EmailSender` in `app/shared/email.py` with an SMTP sender, a fake for tests, and env-var config.
- It matches the design already agreed in `docs/CUSTOMER_PORTAL.md`, "Sending email". Nothing in the code sends email yet.
- Medium risk: it handles SMTP credentials and adds an autouse fixture to the shared `tests/conftest.py`. Nothing a user sees changes.
- The invitation and password-reset flows stay out, as the issue says.

## Scope
Build:
- `app/shared/email.py`, with no imports from any domain package:
  - an `EmailSender` Protocol: `send(to, subject, text, html=None)`.
  - `EmailError`, a typed exception.
  - `SmtpEmailSender` on `smtplib`:
    - port 465 uses implicit TLS (`SMTP_SSL`). Any other port, 587 by default, uses `SMTP` + `STARTTLS`.
    - 10 s timeout, login with username and password, a plain-text body and an optional HTML alternative.
    - SMTP, socket, TLS and timeout failures are wrapped in `EmailError`.
  - `FakeEmailSender`, which records the messages sent to it so tests can check them.
  - `get_email_sender()`, which reads `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` and `MAIL_FROM` lazily:
    - importing the module or creating the app never fails when they are missing.
    - a missing or invalid setting raises a clear `EmailError` naming the variable when a send is attempted.
- Logging must never include the password or message bodies. Bodies will later carry invitation and reset tokens. Recipient and subject are fine to log.
- `tests/conftest.py` gets a fixture, used by default (autouse), that makes `get_email_sender()` return a `FakeEmailSender`, so no test can send real mail. Tests can request it to inspect what was sent.
- Unit tests with `smtplib` mocked:
  - 587 uses STARTTLS and 465 uses `SMTP_SSL`.
  - a connection error raises `EmailError`.
  - missing settings raise `EmailError` only when sending.
  - the fake records messages.
- `.env.example` gets the five variable names, with no values. `docs/PRODUCTION.md` gets the deploy-time checks: the VPS can reach port 587 or 465, and the credentials go in `ENV_FILE_B64`.

Left out: the invitation and password-reset flows, any other email or notification, any UI, any schema change, and any change to the deploy workflow or compose files.

## Why
The design is already settled in `docs/CUSTOMER_PORTAL.md` ("Sending email": SMTP through INGSE's hosting, an `EmailSender` in `shared/`, a fake in tests). `app/shared/` has no email module yet, and nothing else in `app/` uses SMTP or `MAIL_FROM`, so this adds something new and duplicates nothing. It is a small, self-contained module plus a test fixture, so it fits one PR. I rated it medium because it handles credentials and changes the shared `tests/conftest.py`.

## Questions
