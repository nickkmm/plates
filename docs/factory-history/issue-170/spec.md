# Add the SMTP email sender

> Issue #170: Add the email sender (SMTP) for invitations and password resets

## Summary
- Adds `app/shared/email.py`: an `EmailSender` Protocol, an SMTP sender on `smtplib`, a recording fake and a lazy `get_email_sender()` factory, as designed in `docs/CUSTOMER_PORTAL.md`, "Sending email".
- Every test gets the fake by default through an autouse fixture in `tests/conftest.py`, and the SMTP variables are cleared there so no test can ever reach a real server.
- Unit tests mock `smtplib`: STARTTLS on 587, `SMTP_SSL` on 465, failures wrapped in `EmailError`, missing settings failing only at send time, no secrets or bodies in logs.
- Docs: the five variables go in `.env.example`, the env-var table and the deploy checklist. `docs/PRODUCTION.md` describes the production board, not deploys, so the deploy checks go elsewhere (see Assumptions).
- Nothing calls the sender yet. The invitation and reset flows are later tasks.

## Context
- `app/shared/` holds code every domain needs and imports no domain package (`db.py`, `tokens.py`, `uploads.py`, ...). It has no email module yet, and nothing in `app/` uses SMTP or `MAIL_FROM`.
- `app/shared/tokens.py` is the pattern to follow: a module docstring explaining the design, pure code with no Flask, settings read from `os.environ` on every call (never at import), and typed exceptions (`TokenError` and subclasses) so callers never see a third-party exception. Its tests are `tests/core/test_tokens.py` (pure, no database).
- `pyproject.toml` holds mypy to `disallow_untyped_defs` for `app.shared.*`, so the new module needs full type hints. ruff and mypy cover `app` and `tests`.
- `tests/conftest.py` forces the env vars the suite needs at the top of the file and then runs `_load_dotenv_defaults(<repo>/.env)`, which copies every key in the developer's `.env` into `os.environ`. Once the real SMTP credentials are in the main checkout's `.env`, they would leak into test runs unless conftest removes them after that call. The file already uses `monkeypatch`-based fixtures (`clean_db`). `tests/web/test_uploads.py` has an example of an autouse fixture.
- Design source: `docs/CUSTOMER_PORTAL.md`, "Sending email". It names the variables `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` and `MAIL_FROM`, says tests use a fake that records messages, and lists the deploy-time checks: the VPS can reach port 587 or 465, and the credentials go in `ENV_FILE_B64`.
- Docs that list env vars or `app/shared` modules:
  - `.env.example`: names and comments, no real values.
  - `docs/LOCAL_DEVELOPMENT.md`, "Environment variables": a table with Variable, Where it is used and Note. The `JWT_SECRET` and `TURNSTILE_SECRET_KEY` rows already say "must be added to the `ENV_FILE_B64` secret".
  - `docs/ARCHITECTURE.md`, "Manual GitHub configuration": the checklist that names `ENV_FILE_B64`.
  - `docs/DOMAINS.md`: its intro lists the `app/shared` modules, and it has one section per shared module (e.g. "`tokens.py` (JWT access tokens, `app/shared/tokens.py`)").
  - `CLAUDE.md`: the `app/shared/` bullet.
- `docs/PRODUCTION.md` is the production-board doc ("The **Producción** board ..."). It has no deploy or environment section.

## Requirements
1. New module `app/shared/email.py`. It imports only the standard library (`smtplib`, `ssl`, `email.message`, `logging`, `os`, `dataclasses`, `typing`) and no `app.*` domain package. It starts with a module docstring like the one in `tokens.py`, and it is fully typed so it passes mypy under `disallow_untyped_defs`.
2. `EmailError(Exception)` is the one exception type the module raises to callers.
3. `EmailSender` is a `typing.Protocol` with `send(self, to: str, subject: str, text: str, html: str | None = None) -> None`.
4. `SmtpEmailSender` implements `EmailSender`:
   - It builds an `email.message.EmailMessage` with `From` = `MAIL_FROM`, `To` = `to`, `Subject` = `subject`, a plain-text body from `set_content(text)`, and, when `html` is given, an HTML alternative from `add_alternative(html, subtype="html")`.
   - Port 465 connects with `smtplib.SMTP_SSL(host, port, timeout=10, context=ssl.create_default_context())`.
   - Any other port connects with `smtplib.SMTP(host, port, timeout=10)`, then calls `starttls(context=ssl.create_default_context())`.
   - It then calls `login(username, password)` and `send_message(msg)`, and always closes the connection (a `with` block).
   - The timeout is a module constant, `SMTP_TIMEOUT_SECONDS = 10`.
5. Failures are wrapped. `smtplib.SMTPException`, `OSError` (which covers socket errors, `ssl.SSLError` and `TimeoutError`) and the `ValueError` that `EmailMessage` raises for a header containing CR/LF all become `EmailError`, raised `from` the original exception. The `EmailError` message names what failed (for example "could not send email via smtp.example.com:587") and never includes the password or the message body.
6. `get_email_sender() -> EmailSender` returns an `SmtpEmailSender`. It never raises, and importing the module or creating the Flask app never reads or checks the SMTP variables. The settings are read from `os.environ` when `send()` is called:
   - `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD` and `MAIL_FROM` are required. A missing or blank one raises `EmailError` whose message names the variable, for example "SMTP_HOST is not set".
   - `SMTP_PORT` is optional and defaults to 587. A value that is not a positive integer raises `EmailError` naming `SMTP_PORT`.
   - These checks run before any connection is opened.
7. `FakeEmailSender` implements `EmailSender`. Each `send` appends a frozen `SentEmail` dataclass (`to`, `subject`, `text`, `html`) to its public `sent: list[SentEmail]`. It never touches the network.
8. Logging uses `logging.getLogger(__name__)`:
   - Each successful send logs one INFO record with the recipient and the subject.
   - A failure logs the recipient, the host:port and the exception class.
   - No log record ever contains `SMTP_PASSWORD`, the text body or the HTML body. Bodies will later carry invitation and reset tokens.
9. Changes to `tests/conftest.py`:
   - Right after the `_load_dotenv_defaults(...)` call, remove `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` and `MAIL_FROM` from `os.environ`, with a short comment explaining why: a developer's `.env` must never give the suite real credentials.
   - Add an autouse fixture `fake_email_sender`. It creates a `FakeEmailSender`, monkeypatches `app.shared.email.get_email_sender` to return that instance, and yields it, so a test can request `fake_email_sender` to inspect `.sent`.
   - The fixture must not depend on the database. A pure test must still run without Postgres.
10. New tests in `tests/core/test_email.py`. They are pure: no database and no network. They patch `smtplib.SMTP` and `smtplib.SMTP_SSL` in `app.shared.email` with mocks, and set the env with `monkeypatch.setenv`. They cover:
    - port 587: `SMTP` is used with `timeout=10`, `starttls` is called, then `login` and `send_message`; `SMTP_SSL` is not used.
    - port 465: `SMTP_SSL` is used with `timeout=10`; `starttls` is not called.
    - `SMTP_PORT` unset: port 587 is used.
    - the sent message has the right From, To and Subject, a text/plain part and, when `html` is given, a text/html alternative.
    - a connection error (`OSError` or `ConnectionRefusedError` from the `SMTP` constructor) raises `EmailError`, and so does an `smtplib.SMTPAuthenticationError` from `login`.
    - each missing required variable, and a non-numeric `SMTP_PORT`, raises `EmailError` naming the variable at `send()`, while `get_email_sender()` itself succeeds.
    - a subject containing a newline raises `EmailError`.
    - with `caplog` at DEBUG, neither a successful send nor a failed one logs the password or the body text.
    - `FakeEmailSender` records what it was sent.
    - the autouse fixture is active without being requested: `email.get_email_sender()` returns a `FakeEmailSender`.

    A test that exercises the real `get_email_sender` gets the original function in a way the autouse patch cannot hide, for example by binding it at module import.
11. `.env.example` gets an "Email (SMTP)" block with the five variable names and empty values. Its comments say: port 587 uses STARTTLS and 465 uses implicit TLS; the account is INGSE's mail hosting (e.g. `no-responder@ingse.co`); production values go in `ENV_FILE_B64`. No real host, user or password.
12. Doc updates:
    - `docs/LOCAL_DEVELOPMENT.md`, "Environment variables": one row per variable (or a combined row in the style of `POSTGRES_DB / ...`) with "Where it is used" = `app/shared/email.py`. The notes say the variables are read only when sending, that missing ones raise `EmailError` at send time and not at startup, that `SMTP_PORT` defaults to 587 (465 means implicit TLS), that tests clear them and always use the fake, and that in production they go in `ENV_FILE_B64`.
    - `docs/ARCHITECTURE.md`, "Manual GitHub configuration": a new checklist item covering the deploy-time checks: the SMTP variables are in `ENV_FILE_B64`, and the VPS can reach the hosting's SMTP port (587 or 465). Include a check command, e.g. `nc -vz <SMTP_HOST> 587` run on the VPS.
    - `docs/DOMAINS.md`: add `email.py` to the intro's list of `app/shared` modules, and add a section "`email.py` (sending email, `app/shared/email.py`)" after the `tokens.py` one. It describes the Protocol, the two senders, the port rule, the timeout, `EmailError`, the lazy settings, the logging rule and the test fixture, and ends with "**Nothing sends email yet.**", like the `tokens.py` section does.
    - `docs/CUSTOMER_PORTAL.md`, "Sending email": one sentence pointing to `app/shared/email.py` and to the `docs/DOMAINS.md` section.
    - `CLAUDE.md`: add `email.py` (the SMTP sender) to the `app/shared/` bullet's list.
13. No new dependency: `requirements*.txt` stays unchanged.

## Acceptance criteria
1. `.venv/Scripts/python -m pytest tests/core/test_email.py -q` passes, with no Postgres running and no SMTP variables set, and the run collects at least the cases listed in Requirement 10.
2. `grep -n "class EmailSender\|class SmtpEmailSender\|class FakeEmailSender\|class EmailError\|def get_email_sender" app/shared/email.py` shows all five definitions, and `grep -n "^from app\|^import app" app/shared/email.py` prints nothing.
3. `.venv/Scripts/python -c "import os; [os.environ.pop(k, None) for k in ('SMTP_HOST','SMTP_PORT','SMTP_USERNAME','SMTP_PASSWORD','MAIL_FROM')]; from app.shared.email import get_email_sender; s = get_email_sender(); print(type(s).__name__)"` prints `SmtpEmailSender` without raising. Calling `s.send('a@b.co', 's', 't')` in the same setup raises `EmailError` with a message that contains `SMTP_HOST`.
4. In the tests, with port 587 the mocked `smtplib.SMTP` gets `timeout=10` and its `starttls` is called. With port 465 the mocked `smtplib.SMTP_SSL` gets `timeout=10` and `starttls` is never called. An `OSError` from the constructor surfaces as `EmailError`. Verify by reading `tests/core/test_email.py` and running criterion 1.
5. `tests/conftest.py` defines an `@pytest.fixture(autouse=True)` named `fake_email_sender`, and pops the five SMTP variables after `_load_dotenv_defaults`. Check with `grep -n "fake_email_sender\|SMTP_PASSWORD" tests/conftest.py`. A test in `test_email.py` that does not request the fixture asserts that `app.shared.email.get_email_sender()` returns a `FakeEmailSender`.
6. The caplog tests in `test_email.py` assert that the password and the body text appear in no log record for a successful send and for a failed one.
7. `.env.example` contains the lines `SMTP_HOST=`, `SMTP_PORT=`, `SMTP_USERNAME=`, `SMTP_PASSWORD=` and `MAIL_FROM=`, each with an empty value. Check with `grep -nE "^(SMTP_|MAIL_FROM)" .env.example`.
8. Each of `docs/LOCAL_DEVELOPMENT.md`, `docs/DOMAINS.md` and `CLAUDE.md` mentions `app/shared/email.py` or `email.py` as required. `docs/ARCHITECTURE.md` has a checklist item naming `ENV_FILE_B64` and port 587/465 for SMTP. Check with `grep -n "email.py\|SMTP" docs/LOCAL_DEVELOPMENT.md docs/DOMAINS.md docs/ARCHITECTURE.md docs/CUSTOMER_PORTAL.md CLAUDE.md`.
9. `git diff --stat origin/main` shows no change to `requirements*.txt`, `app/web/app.py`, `docker-compose.yml`, `.github/workflows/*`, `app/migrations/` or `factory/`.

## Out of scope
- The invitation and password-reset flows, and any caller of the sender: no route, service or template uses it in this PR.
- Any other email or notification, email templates, queues, retries or async sending.
- Any UI, schema change, migration or OpenAPI change.
- Startup validation of the SMTP variables in `app/web/app.py`: the app must start without them.
- Changes to `docker-compose.yml`, `web.Dockerfile`, `.github/workflows/*` or the real `ENV_FILE_B64` secret. Doing the VPS port check itself is a deploy-time step for the owner. The PR only documents it.
- New dependencies (no Flask-Mail, no third-party email SDK), and settings beyond the five named variables (no `SMTP_USE_TLS`, no reply-to, no sender display name).
- Editing `docs/PRODUCTION.md` (see Assumptions) and the protected `factory/checks.sh` and `factory/config.json`.

## Assumptions
- The deploy-time checks go in `docs/ARCHITECTURE.md` ("Manual GitHub configuration", where `ENV_FILE_B64` is documented) and `docs/LOCAL_DEVELOPMENT.md` (the env-var table), not in `docs/PRODUCTION.md`. Reason: `docs/PRODUCTION.md` documents the production board and has no deploy section. The issue named it by mistake.
- `get_email_sender()` always returns an `SmtpEmailSender` and checks the settings in `send()`. Reason: the issue and intake say a clear error when sending, not at import, and checking at send time keeps future callers simple.
- `SMTP_PORT` is optional with a default of 587, and only 465 means implicit TLS. Reason: intake's scope says "Any other port, 587 by default".
- Username and password are required. There is no unauthenticated relay mode. Reason: INGSE's hosting needs an account login, and the issue asks for no extra options.
- The autouse fixture patches the module attribute `app.shared.email.get_email_sender`. Clearing the SMTP variables in conftest is the second guard, so even a caller that bypasses the patch cannot reach a real server. Reason: it keeps "nothing is sent in CI" true no matter how future callers import the function.
- A header containing CR/LF is turned into `EmailError`. Reason: this is a small security gain that the "base, not a ceiling" clause allows, and it keeps one error type for callers.
