"""Tests for app/shared/email.py -- the SMTP sender and its fake.
Pure: no database, no network. smtplib.SMTP and smtplib.SMTP_SSL are mocks, and
tests/conftest.py clears the SMTP variables, so each test sets its own."""

from __future__ import annotations

import logging
import smtplib
from unittest.mock import MagicMock

import pytest

from app.shared import email
from app.shared.email import (
    SMTP_TIMEOUT_SECONDS,
    EmailError,
    FakeEmailSender,
    SentEmail,
    SmtpEmailSender,
)

# Bound at import, before the autouse `fake_email_sender` fixture patches the
# module attribute for each test.
_real_get_email_sender = email.get_email_sender

_PASSWORD = "s3cret-smtp-password"
_TEXT = "Your invitation link: https://example.test/invite?token=TEXT-TOKEN"
_HTML = "<p>Your invitation link: <a href='https://example.test/invite?token=HTML-TOKEN'>open</a></p>"

_SETTINGS = {
    "SMTP_HOST": "smtp.example.com",
    "SMTP_PORT": "587",
    "SMTP_USERNAME": "no-responder@example.com",
    "SMTP_PASSWORD": _PASSWORD,
    "MAIL_FROM": "no-responder@example.com",
}


@pytest.fixture
def smtp_env(monkeypatch: pytest.MonkeyPatch) -> pytest.MonkeyPatch:
    for name, value in _SETTINGS.items():
        monkeypatch.setenv(name, value)
    return monkeypatch


@pytest.fixture
def smtp_mocks(monkeypatch: pytest.MonkeyPatch) -> tuple[MagicMock, MagicMock]:
    smtp_cls = MagicMock(name="SMTP")
    smtp_ssl_cls = MagicMock(name="SMTP_SSL")
    monkeypatch.setattr(email.smtplib, "SMTP", smtp_cls)
    monkeypatch.setattr(email.smtplib, "SMTP_SSL", smtp_ssl_cls)
    return smtp_cls, smtp_ssl_cls


def _send(html: str | None = None) -> None:
    _real_get_email_sender().send("cliente@example.com", "Invitación", _TEXT, html)


class TestSmtpConnection:
    def test_port_587_uses_starttls(self, smtp_env, smtp_mocks):
        smtp_cls, smtp_ssl_cls = smtp_mocks
        _send()
        smtp_cls.assert_called_once_with("smtp.example.com", 587, timeout=10)
        conn = smtp_cls.return_value
        assert conn.method_calls[0][0] == "starttls"
        assert [c[0] for c in conn.method_calls] == ["starttls", "login", "send_message"]
        conn.login.assert_called_once_with("no-responder@example.com", _PASSWORD)
        conn.__exit__.assert_called_once()
        smtp_ssl_cls.assert_not_called()

    def test_port_465_uses_implicit_tls(self, smtp_env, smtp_mocks):
        smtp_cls, smtp_ssl_cls = smtp_mocks
        smtp_env.setenv("SMTP_PORT", "465")
        _send()
        smtp_ssl_cls.assert_called_once()
        args, kwargs = smtp_ssl_cls.call_args
        assert args == ("smtp.example.com", 465)
        assert kwargs["timeout"] == 10
        assert kwargs["context"] is not None
        conn = smtp_ssl_cls.return_value
        conn.starttls.assert_not_called()
        conn.login.assert_called_once()
        conn.send_message.assert_called_once()
        conn.__exit__.assert_called_once()
        smtp_cls.assert_not_called()

    def test_unset_port_defaults_to_587(self, smtp_env, smtp_mocks):
        smtp_cls, smtp_ssl_cls = smtp_mocks
        smtp_env.delenv("SMTP_PORT")
        _send()
        smtp_cls.assert_called_once_with("smtp.example.com", 587, timeout=10)
        smtp_cls.return_value.starttls.assert_called_once()
        smtp_ssl_cls.assert_not_called()

    def test_timeout_constant(self):
        assert SMTP_TIMEOUT_SECONDS == 10


class TestMessage:
    def _sent_message(self, smtp_mocks):
        smtp_cls, _ = smtp_mocks
        (msg,), _ = smtp_cls.return_value.send_message.call_args
        return msg

    def test_text_only(self, smtp_env, smtp_mocks):
        _send()
        msg = self._sent_message(smtp_mocks)
        assert msg["From"] == "no-responder@example.com"
        assert msg["To"] == "cliente@example.com"
        assert msg["Subject"] == "Invitación"
        assert msg.get_content_type() == "text/plain"
        assert msg.get_content().strip() == _TEXT

    def test_html_alternative(self, smtp_env, smtp_mocks):
        _send(html=_HTML)
        msg = self._sent_message(smtp_mocks)
        assert msg.get_content_type() == "multipart/alternative"
        parts = list(msg.iter_parts())
        assert [p.get_content_type() for p in parts] == ["text/plain", "text/html"]
        assert parts[0].get_content().strip() == _TEXT
        assert parts[1].get_content().strip() == _HTML

    def test_subject_with_newline_raises(self, smtp_env, smtp_mocks):
        smtp_cls, _ = smtp_mocks
        with pytest.raises(EmailError):
            _real_get_email_sender().send("cliente@example.com", "Hola\nBcc: x@evil.test", _TEXT)
        smtp_cls.assert_not_called()

    def test_recipient_with_newline_raises(self, smtp_env, smtp_mocks):
        with pytest.raises(EmailError):
            _real_get_email_sender().send("a@b.co\r\nBcc: x@evil.test", "s", _TEXT)


class TestFailures:
    def test_connection_refused(self, smtp_env, smtp_mocks):
        smtp_cls, _ = smtp_mocks
        smtp_cls.side_effect = ConnectionRefusedError("refused")
        with pytest.raises(EmailError, match="smtp.example.com:587") as info:
            _send()
        assert isinstance(info.value.__cause__, ConnectionRefusedError)

    def test_os_error(self, smtp_env, smtp_mocks):
        smtp_cls, _ = smtp_mocks
        smtp_cls.side_effect = OSError("network unreachable")
        with pytest.raises(EmailError):
            _send()

    def test_timeout(self, smtp_env, smtp_mocks):
        smtp_cls, _ = smtp_mocks
        smtp_cls.side_effect = TimeoutError()
        with pytest.raises(EmailError):
            _send()

    def test_authentication_error(self, smtp_env, smtp_mocks):
        smtp_cls, _ = smtp_mocks
        smtp_cls.return_value.login.side_effect = smtplib.SMTPAuthenticationError(535, b"bad credentials")
        with pytest.raises(EmailError) as info:
            _send()
        assert isinstance(info.value.__cause__, smtplib.SMTPAuthenticationError)
        assert _PASSWORD not in str(info.value)
        assert _TEXT not in str(info.value)
        smtp_cls.return_value.send_message.assert_not_called()
        smtp_cls.return_value.__exit__.assert_called_once()


class TestSettings:
    @pytest.mark.parametrize("name", ["SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD", "MAIL_FROM"])
    def test_missing_required_variable(self, smtp_env, smtp_mocks, name):
        smtp_cls, smtp_ssl_cls = smtp_mocks
        smtp_env.delenv(name)
        sender = _real_get_email_sender()
        with pytest.raises(EmailError, match=name):
            sender.send("cliente@example.com", "s", _TEXT)
        smtp_cls.assert_not_called()
        smtp_ssl_cls.assert_not_called()

    @pytest.mark.parametrize("name", ["SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD", "MAIL_FROM"])
    def test_blank_required_variable(self, smtp_env, smtp_mocks, name):
        smtp_env.setenv(name, "  ")
        with pytest.raises(EmailError, match=name):
            _send()

    @pytest.mark.parametrize("value", ["abc", "0", "-1", "58 7"])
    def test_bad_port(self, smtp_env, smtp_mocks, value):
        smtp_cls, _ = smtp_mocks
        smtp_env.setenv("SMTP_PORT", value)
        with pytest.raises(EmailError, match="SMTP_PORT"):
            _send()
        smtp_cls.assert_not_called()

    def test_get_email_sender_needs_no_settings(self):
        # conftest cleared every SMTP variable; building the sender still works.
        assert isinstance(_real_get_email_sender(), SmtpEmailSender)


@pytest.mark.parametrize("address", ["a@[b.co", "ana@empresa.com\r\nBcc: otra@empresa.com"])
def test_a_malformed_address_is_an_email_error(address, smtp_env, smtp_mocks):
    smtp_cls, _ = smtp_mocks
    with pytest.raises(EmailError):
        _real_get_email_sender().send(address, "Invitación", _TEXT)
    smtp_cls.assert_not_called()


class TestLogging:
    def _assert_no_secrets(self, caplog):
        for record in caplog.records:
            message = record.getMessage()
            for secret in (_PASSWORD, _TEXT, _HTML, "TEXT-TOKEN", "HTML-TOKEN", "cliente@example.com"):
                assert secret not in message
                assert secret not in str(record.args)

    def test_success_logs_the_subject_only(self, smtp_env, smtp_mocks, caplog):
        caplog.set_level(logging.DEBUG)
        _send(html=_HTML)
        records = [r for r in caplog.records if r.name == "app.shared.email"]
        assert len(records) == 1
        assert records[0].levelno == logging.INFO
        assert "Invitación" in records[0].getMessage()
        self._assert_no_secrets(caplog)

    def test_failure_logs_no_secrets(self, smtp_env, smtp_mocks, caplog):
        caplog.set_level(logging.DEBUG)
        smtp_cls, _ = smtp_mocks
        smtp_cls.return_value.login.side_effect = smtplib.SMTPAuthenticationError(535, b"bad credentials")
        with pytest.raises(EmailError):
            _send(html=_HTML)
        messages = [r.getMessage() for r in caplog.records if r.name == "app.shared.email"]
        assert any(
            m.count("smtp.example.com:587") == 1 and "SMTPAuthenticationError" in m
            for m in messages
        )
        self._assert_no_secrets(caplog)


class TestFake:
    def test_records_sent_messages(self):
        sender = FakeEmailSender()
        sender.send("a@b.co", "Hola", "texto")
        sender.send("c@d.co", "Reset", "texto 2", html="<p>html</p>")
        assert sender.sent == [
            SentEmail(to="a@b.co", subject="Hola", text="texto", html=None),
            SentEmail(to="c@d.co", subject="Reset", text="texto 2", html="<p>html</p>"),
        ]

    def test_autouse_fixture_is_active_without_being_requested(self):
        assert isinstance(email.get_email_sender(), FakeEmailSender)

    def test_fixture_returns_the_patched_instance(self, fake_email_sender):
        email.get_email_sender().send("a@b.co", "s", "t")
        assert fake_email_sender.sent == [SentEmail(to="a@b.co", subject="s", text="t", html=None)]
