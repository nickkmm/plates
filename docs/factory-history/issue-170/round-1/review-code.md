VERDICT: PASS

## Summary
- Adds app/shared/email.py: stdlib-only EmailSender Protocol, SmtpEmailSender (465 = SMTP_SSL, otherwise STARTTLS, 10 s timeout), FakeEmailSender and a lazy get_email_sender(). It matches the spec.
- Settings are read at send() and checked before any connection. Failures become EmailError with "raise from". No password or body reaches a log record or an error message.
- tests/conftest.py clears the five SMTP variables after the .env load and adds a DB-free autouse fake_email_sender fixture.
- tests/core/test_email.py is pure and covers every Requirement 10 case. The docs and .env.example are updated as listed in the spec. No new dependencies, and nothing calls the sender yet.

## Findings
None.

## Notes
- The diff stat in build.md was taken against a stale origin/main and lists unrelated files. The real branch diff (three-dot) touches only the 9 expected files.
- Nit: the test names for the CR/LF recipient and subject cases are good. A short comment on why the "with smtp" block also runs for SMTP_SSL could help, but it is not needed.
