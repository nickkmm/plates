ESCALATE

## Summary
- Adds `app/shared/email.py`: an `EmailSender` Protocol, an SMTP sender on stdlib `smtplib` (465 = `SMTP_SSL`, otherwise STARTTLS, 10 s timeout), a recording `FakeEmailSender`, `EmailError` and a lazy `get_email_sender()`. Nothing calls it yet.
- `tests/conftest.py` removes the five SMTP variables after loading `.env` and adds an autouse `fake_email_sender` fixture, so no test can send real mail.
- Round 1 passed: `GATE: PASS` (2439 tests), and the code and security reviews both say `VERDICT: PASS` with no findings.
- I'm escalating because the change adds five environment variables and the ability to send email. Both need a person to check before merging, since every merge to `main` deploys to production.

## Why
Every acceptance criterion is met, the gate and both reviews pass, and the diff stays inside intake's Scope (9 files, no new dependency, no compose, workflow, migration or `app/web/app.py` change). The project rules still require a person to check any change that adds environment variables, and the factory rules escalate anything that sends email. So the recommendation is to wait until the owner has done the deploy-time checks below.

## Acceptance criteria
1. `pytest tests/core/test_email.py` passes with no Postgres and no SMTP variables: met. I re-ran it myself: 30 passed in 0.37s.
2. The five definitions are present and there are no `app` imports: met. I read `app/shared/email.py`; it imports only the standard library.
3. `get_email_sender()` returns `SmtpEmailSender` without the variables, and `send` raises `EmailError` naming `SMTP_HOST`: met. I ran the one-liner myself and got `SmtpEmailSender`, then `EmailError SMTP_HOST is not set`.
4. The tests check STARTTLS with `timeout=10` on 587, `SMTP_SSL` with no starttls on 465, and an `OSError` becoming `EmailError`: met (build.md names the tests, the code matches, and they pass).
5. conftest pops the variables after `_load_dotenv_defaults` and defines the autouse `fake_email_sender`: met. I read the conftest diff, and a test asserts the fixture is active without being requested.
6. The caplog tests show no password or body in the logs: met. The code logs only the recipient, the subject, host:port and the exception class.
7. `.env.example` has the five variables with empty values: met (I read the diff).
8. The docs mention `email.py` and SMTP, and ARCHITECTURE.md has an `ENV_FILE_B64` / 587-465 checklist item: met (I read the CLAUDE.md and ARCHITECTURE.md diffs). DOMAINS.md, LOCAL_DEVELOPMENT.md and CUSTOMER_PORTAL.md are in the diff stat.
9. No change to requirements, `app/web/app.py`, compose, workflows, migrations or `factory/`: met. `git diff --stat origin/main...HEAD` lists only the 9 expected files. The longer list in build.md came from a stale two-dot diff, as the code review notes.

## For the human
Recommendation: don't merge yet

The code is ready and low risk: nothing calls the sender, and the app starts without the variables. But under this project's rules it needs your check first, because:

- **It adds environment variables** (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `MAIL_FROM`). Merging deploys to production, so confirm you are fine with them not being set yet (only a send would fail). Or add them to the `ENV_FILE_B64` secret, and check that the VPS can reach the mail hosting with `nc -vz <SMTP_HOST> 587` (or 465), as described in `docs/ARCHITECTURE.md`.
- **It adds the ability to send email**, and the factory always escalates that.
- **The security review notes** that the INFO and WARNING log lines include the recipient address (`app/shared/email.py`, the `logger.warning` and `logger.info` calls in `SmtpEmailSender.send`). The spec asked for this, but once the invitation and reset flows call the sender, those addresses are customers' personal data (Ley 1581), and Sentry's default logging integration would keep them as breadcrumbs. You can merge this as it is and file a follow-up to mask the recipient, or log an id instead, before any caller is added. The other notes are for later work: callers should pass one validated address, and the future endpoints need a rate limit.

Files to look at: `app/shared/email.py`, `tests/conftest.py`, `tests/core/test_email.py`, `.env.example`, `docs/ARCHITECTURE.md`.
