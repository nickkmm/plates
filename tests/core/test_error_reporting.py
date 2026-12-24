from __future__ import annotations

import http.server
import json
import threading
from collections.abc import Callable, Iterator
from typing import Any

import pytest
import sentry_sdk
from sentry_sdk.envelope import Envelope
from sentry_sdk.transport import Transport

from app.shared.error_reporting import error_reporting_options
from app.siigo import client

real_request = client._request

ACCESS_KEY = "access-key-that-must-stay-secret"
TOKEN = "token-that-must-stay-secret"
DOCUMENT_NUMBER = "1090123456"


class EventRecorder(Transport):
    def __init__(self) -> None:
        super().__init__()
        self.events: list[Any] = []

    def capture_envelope(self, envelope: Envelope) -> None:
        self.events.append(envelope.get_event())


class UnreliableSiigo(http.server.BaseHTTPRequestHandler):
    dropped_path = ""

    def answer_request(self) -> None:
        self.rfile.read(int(self.headers.get("Content-Length") or 0))
        path = self.path.partition("?")[0]
        if path == self.dropped_path:
            self.close_connection = True
            return
        payload: dict[str, Any] = {"pagination": {"total_results": 0}, "results": []}
        if path == "/auth":
            payload = {"access_token": TOKEN, "expires_in": 86_400}
        reply = json.dumps(payload).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(reply)))
        self.end_headers()
        self.wfile.write(reply)

    do_GET = answer_request
    do_POST = answer_request

    def log_message(self, format: str, *args: Any) -> None:
        pass


@pytest.fixture
def siigo(monkeypatch: pytest.MonkeyPatch) -> Iterator[type[UnreliableSiigo]]:
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), UnreliableSiigo)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setattr(client, "BASE_URL", f"http://127.0.0.1:{server.server_port}")
    monkeypatch.setattr(client, "_request", real_request)
    monkeypatch.setattr(UnreliableSiigo, "dropped_path", "")
    monkeypatch.setenv("SIIGO_USERNAME", "api@example.com")
    monkeypatch.setenv("SIIGO_ACCESS_KEY", ACCESS_KEY)
    monkeypatch.setenv("SIIGO_PARTNER_ID", "plates")
    yield UnreliableSiigo
    server.shutdown()
    server.server_close()


@pytest.fixture
def events() -> Iterator[list[Any]]:
    recorder = EventRecorder()
    sentry = sentry_sdk.Client(
        dsn="https://public@sentry.invalid/1", transport=recorder, **error_reporting_options()
    )
    with sentry_sdk.isolation_scope(), sentry_sdk.new_scope() as scope:
        scope.set_client(sentry)
        yield recorder.events
    sentry.close()


@pytest.mark.parametrize(
    ("dropped_path", "call"),
    [
        ("/auth", lambda: client.create_journal({"number": 1})),
        ("/v1/journals", lambda: client.create_journal({"number": 1})),
        ("/v1/customers", lambda: client.find_customer(DOCUMENT_NUMBER)),
    ],
    ids=["sign-in", "write", "customer lookup"],
)
def test_a_reported_siigo_outage_carries_no_secret(
    siigo: type[UnreliableSiigo], events: list[Any], dropped_path: str, call: Callable[[], Any]
) -> None:
    siigo.dropped_path = dropped_path

    with pytest.raises(client.SiigoUnavailable) as caught:
        call()
    sentry_sdk.capture_exception(caught.value)

    [event] = events
    assert event["exception"]["values"][-1]["type"] == "SiigoUnavailable"
    for secret in (ACCESS_KEY, TOKEN, DOCUMENT_NUMBER):
        assert secret not in json.dumps(event, default=str)


def test_a_later_error_does_not_carry_an_earlier_query_string(
    siigo: type[UnreliableSiigo], events: list[Any]
) -> None:
    assert client.find_customer(DOCUMENT_NUMBER) is None
    sentry_sdk.capture_exception(RuntimeError("unrelated"))

    [event] = events
    requests = [crumb for crumb in event["breadcrumbs"]["values"] if crumb["category"] == "httplib"]
    assert [request["data"]["url"].endswith("/v1/customers") for request in requests] == [False, True]
    assert DOCUMENT_NUMBER not in json.dumps(event, default=str)
