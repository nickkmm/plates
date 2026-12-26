"""Sending email: the SMTP sender (docs/CUSTOMER_PORTAL.md, "Sending email").

Callers depend on the `EmailSender` Protocol and get one from
`get_email_sender()`. In production that is `SmtpEmailSender`, which sends
through INGSE's mail hosting with `smtplib`: port 465 is implicit TLS
(`SMTP_SSL`), any other port (587 by default) is plain SMTP upgraded with
STARTTLS. Tests use `FakeEmailSender`, which only records the messages
(tests/conftest.py patches `get_email_sender` to return one), so nothing is
ever sent from the suite.

Pure: no web framework, no database. The settings (`SMTP_HOST`,
`SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `MAIL_FROM`) are read from
the environment on every `send()`, never at import, so the app starts
without them and a missing one only fails the send. Every failure is
translated into EmailError, so callers never see an `smtplib`, socket or
`ssl` exception. Bodies will carry invitation and reset tokens: neither they
nor the password ever reach a log record or an EmailError message.
"""

from __future__ import annotations

import logging
import os
import smtplib
import ssl
import threading
from collections.abc import Callable
from dataclasses import dataclass, field
from email.message import EmailMessage
from typing import Protocol

SMTP_TIMEOUT_SECONDS = 10
DEFAULT_SMTP_PORT = 587
# The one port that means implicit TLS; any other one uses STARTTLS.
_IMPLICIT_TLS_PORT = 465

logger = logging.getLogger(__name__)


class EmailError(Exception):
    """An email that could not be sent: missing or bad settings, an invalid
    header, or a connection, TLS, login or SMTP failure."""


class EmailSender(Protocol):
    def send(self, to: str, subject: str, text: str, html: str | None = None) -> None: ...


@dataclass(frozen=True)
class _SmtpSettings:
    host: str
    port: int
    username: str
    password: str
    mail_from: str


def _required(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise EmailError(f"{name} is not set")
    return value


def _settings() -> _SmtpSettings:
    host = _required("SMTP_HOST")
    username = _required("SMTP_USERNAME")
    password = _required("SMTP_PASSWORD")
    mail_from = _required("MAIL_FROM")
    raw_port = os.environ.get("SMTP_PORT", "").strip()
    if not raw_port:
        port = DEFAULT_SMTP_PORT
    elif raw_port.isdigit() and int(raw_port) > 0:
        port = int(raw_port)
    else:
        raise EmailError("SMTP_PORT must be a positive integer")
    return _SmtpSettings(host, port, username, password, mail_from)


def _build_message(mail_from: str, to: str, subject: str, text: str, html: str | None) -> EmailMessage:
    msg = EmailMessage()
    msg["From"] = mail_from
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    if html is not None:
        msg.add_alternative(html, subtype="html")
    return msg


class SmtpEmailSender:
    """Sends through the SMTP server the environment names, one connection per message."""

    def send(self, to: str, subject: str, text: str, html: str | None = None) -> None:
        settings = _settings()
        try:
            msg = _build_message(settings.mail_from, to, subject, text, html)
        except ValueError as exc:
            # EmailMessage refuses a header with CR/LF (header injection).
            raise EmailError("invalid email header (it contains a line break)") from exc

        server = f"{settings.host}:{settings.port}"
        try:
            context = ssl.create_default_context()
            smtp: smtplib.SMTP
            if settings.port == _IMPLICIT_TLS_PORT:
                smtp = smtplib.SMTP_SSL(
                    settings.host, settings.port, timeout=SMTP_TIMEOUT_SECONDS, context=context
                )
            else:
                smtp = smtplib.SMTP(settings.host, settings.port, timeout=SMTP_TIMEOUT_SECONDS)
            with smtp:
                if settings.port != _IMPLICIT_TLS_PORT:
                    smtp.starttls(context=context)
                smtp.login(settings.username, settings.password)
                smtp.send_message(msg)
        except (smtplib.SMTPException, OSError) as exc:
            logger.warning("Email via %s failed: %s", server, type(exc).__name__)
            raise EmailError(f"could not send email via {server} ({type(exc).__name__})") from exc
        logger.info("Email sent: %s", subject)


@dataclass(frozen=True)
class SentEmail:
    to: str
    subject: str
    text: str
    html: str | None


@dataclass
class FakeEmailSender:
    """Records every message in `sent` and never touches the network (tests)."""

    sent: list[SentEmail] = field(default_factory=list)

    def send(self, to: str, subject: str, text: str, html: str | None = None) -> None:
        self.sent.append(SentEmail(to=to, subject=subject, text=text, html=html))


def get_email_sender() -> EmailSender:
    """The sender to use. Never raises: the settings are checked at send time."""
    return SmtpEmailSender()


def run_in_background(task: Callable[[], None]) -> None:
    threading.Thread(target=task, daemon=True).start()


def send_in_background(to: str, subject: str, text: str) -> None:
    sender = get_email_sender()

    def send() -> None:
        try:
            sender.send(to, subject, text)
        except EmailError as exc:
            logger.warning("Background email not sent: %s", exc)

    run_in_background(send)
