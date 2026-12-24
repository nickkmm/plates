from __future__ import annotations

import http.server
import json
import logging
import threading
from collections.abc import Callable, Iterator, Mapping
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import parse_qs, urlsplit

import pytest

from app.siigo import client, smoke
from app.siigo.client import HttpAnswer, SiigoError, SiigoNotConfigured, SiigoUnavailable

real_request = client._request

ACCESS_KEY = "access-key-that-must-stay-secret"
FIRST_TOKEN = "token-1-that-must-stay-secret"
SECOND_TOKEN = "token-2-that-must-stay-secret"
DOCUMENT_NUMBER = "1090123456"
ALREADY_EXISTS = {
    "Status": 400,
    "Errors": [
        {
            "Code": "already_exists",
            "Message": "The number already exists: 1",
            "Params": ["number"],
            "Detail": "Check the API documentation",
        }
    ],
}


@dataclass(frozen=True)
class SentRequest:
    method: str
    path: str
    body: dict[str, Any] | None
    timeout: float
    headers: Mapping[str, str]


@dataclass
class FakeSiigo:
    now: float = 1_000.0
    seconds_per_request: float = 0.0
    token_lifetime: float = 86_400.0
    sent: list[SentRequest] = field(default_factory=list)
    answers: list[HttpAnswer | Exception] = field(default_factory=list)
    auth_answer: HttpAnswer | None = None

    def request(
        self, method: str, path: str, body: dict[str, Any] | None, timeout: float, headers: Mapping[str, str]
    ) -> HttpAnswer:
        self.sent.append(SentRequest(method, path, body, timeout, headers))
        self.now += self.seconds_per_request
        if path == "/auth":
            token = f"token-{len(self.sign_ins)}-that-must-stay-secret"
            return self.auth_answer or answer(
                200, {"access_token": token, "expires_in": self.token_lifetime, "token_type": "Bearer"}
            )
        reply = self.answers.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply

    @property
    def sign_ins(self) -> list[SentRequest]:
        return [request for request in self.sent if request.path == "/auth"]

    @property
    def calls(self) -> list[SentRequest]:
        return [request for request in self.sent if request.path != "/auth"]


def answer(status: int, payload: Any) -> HttpAnswer:
    return HttpAnswer(status, json.dumps(payload))


def page_of(*results: dict[str, Any], total: int | None = None) -> HttpAnswer:
    return answer(
        200,
        {"pagination": {"total_results": len(results) if total is None else total}, "results": list(results)},
    )


@pytest.fixture
def siigo(monkeypatch: pytest.MonkeyPatch) -> FakeSiigo:
    fake = FakeSiigo()
    monkeypatch.setenv("SIIGO_USERNAME", "api@example.com")
    monkeypatch.setenv("SIIGO_ACCESS_KEY", ACCESS_KEY)
    monkeypatch.setenv("SIIGO_PARTNER_ID", "plates")
    monkeypatch.setattr(client, "_request", fake.request)
    monkeypatch.setattr(client, "_now", lambda: fake.now)
    return fake


class TestToken:
    def test_is_reused_between_calls(self, siigo: FakeSiigo) -> None:
        siigo.answers = [answer(201, {"name": "CC-100-1"}), answer(201, {"name": "CC-100-2"})]

        client.create_journal({"number": 1})
        client.create_journal({"number": 2})

        assert len(siigo.sign_ins) == 1
        assert siigo.sign_ins[0].body == {"username": "api@example.com", "access_key": ACCESS_KEY}
        assert siigo.sign_ins[0].headers["Partner-Id"] == "plates"
        assert [call.headers["Authorization"] for call in siigo.calls] == [f"Bearer {FIRST_TOKEN}"] * 2
        assert all(call.headers["Partner-Id"] == "plates" for call in siigo.calls)
        assert all(call.headers["Content-Type"] == "application/json" for call in siigo.calls)

    @pytest.mark.parametrize(("seconds_left", "sign_ins"), [(601, 1), (599, 2)])
    def test_is_renewed_under_ten_minutes_before_it_expires(
        self, siigo: FakeSiigo, seconds_left: int, sign_ins: int
    ) -> None:
        siigo.answers = [answer(201, {}), answer(201, {})]

        client.create_customer({})
        siigo.now += siigo.token_lifetime - seconds_left
        client.create_customer({})

        assert len(siigo.sign_ins) == sign_ins

    def test_is_renewed_once_after_a_401(self, siigo: FakeSiigo) -> None:
        siigo.answers = [answer(401, {}), answer(201, {"name": "CC-100-1"})]

        assert client.create_journal({"number": 1}) == {"name": "CC-100-1"}

        assert [call.headers["Authorization"] for call in siigo.calls] == [
            f"Bearer {FIRST_TOKEN}",
            f"Bearer {SECOND_TOKEN}",
        ]

    def test_a_second_401_is_an_error(self, siigo: FakeSiigo) -> None:
        siigo.answers = [answer(401, {}), answer(401, {})]

        with pytest.raises(SiigoError) as caught:
            client.create_journal({"number": 1})

        assert caught.value.status == 401
        assert len(siigo.calls) == 2

    @pytest.mark.parametrize("payload", [{}, [], {"access_token": "broken\ntoken"}, {"access_token": 5}])
    def test_an_unusable_sign_in_answer_is_unavailable(self, siigo: FakeSiigo, payload: Any) -> None:
        siigo.auth_answer = answer(200, payload)

        with pytest.raises(SiigoUnavailable):
            client.create_journal({"number": 1})

        assert siigo.calls == []


class TestErrors:
    def test_a_400_carries_siigos_error(self, siigo: FakeSiigo) -> None:
        siigo.answers = [answer(400, ALREADY_EXISTS)]

        with pytest.raises(SiigoError) as caught:
            client.create_journal({"number": 1})

        error = caught.value
        assert (error.status, error.code, error.params) == (400, "already_exists", ("number",))
        assert error.message == str(error) == "The number already exists: 1"
        assert json.loads(error.raw) == ALREADY_EXISTS

    @pytest.mark.parametrize(
        "body", ["<html>" + "x" * 5_000, "[]", '{"Errors": []}', '{"Errors": ["x"]}', '{"Errors": [{}]}']
    )
    def test_a_400_of_another_shape_is_still_a_siigo_error(self, siigo: FakeSiigo, body: str) -> None:
        siigo.answers = [HttpAnswer(400, body)]

        with pytest.raises(SiigoError) as caught:
            client.create_journal({"number": 1})

        assert caught.value.message == "Siigo respondió con el estado 400"
        assert caught.value.raw == body[:2_000]

    @pytest.mark.parametrize(
        "failure",
        [
            TimeoutError(),
            ConnectionResetError(),
            client.HTTPException(),
            *(HttpAnswer(status, "{}") for status in (408, 429, 500, 503)),
            HttpAnswer(200, "not json"),
            HttpAnswer(200, "[]"),
        ],
        ids=lambda failure: str(getattr(failure, "status", type(failure).__name__)),
    )
    def test_an_outage_is_unavailable_and_never_retried(
        self, siigo: FakeSiigo, failure: HttpAnswer | Exception
    ) -> None:
        siigo.answers = [failure]

        with pytest.raises(SiigoUnavailable):
            client.create_journal({"number": 1})

        assert len(siigo.calls) == 1

    @pytest.mark.parametrize("missing", ["SIIGO_USERNAME", "SIIGO_ACCESS_KEY", "SIIGO_PARTNER_ID"])
    def test_missing_credentials_send_nothing(
        self, siigo: FakeSiigo, monkeypatch: pytest.MonkeyPatch, missing: str
    ) -> None:
        monkeypatch.setenv(missing, " ")

        with pytest.raises(SiigoNotConfigured, match="^La integración con Siigo no está configurada$"):
            client.create_journal({"number": 1})

        assert siigo.sent == []


class TestBudget:
    def test_signing_in_uses_up_part_of_it(self, siigo: FakeSiigo) -> None:
        siigo.seconds_per_request = 2
        siigo.answers = [answer(201, {})]

        client.create_journal({"number": 1}, budget=client.INLINE_BUDGET_SECONDS)

        assert [request.timeout for request in siigo.sent] == [5, 3]

    def test_nothing_is_sent_once_it_is_spent(self, siigo: FakeSiigo) -> None:
        siigo.seconds_per_request = 5

        with pytest.raises(SiigoUnavailable):
            client.create_journal({"number": 1}, budget=client.INLINE_BUDGET_SECONDS)

        assert siigo.calls == []


class TestSecrets:
    @pytest.mark.parametrize(
        "reply",
        [
            answer(201, {"name": "CC-100-1"}),
            answer(400, {"Errors": [{"Code": "x", "Message": f"bad {FIRST_TOKEN}"}]}),
            HttpAnswer(500, FIRST_TOKEN),
            TimeoutError(),
        ],
        ids=["created", "rejected", "outage", "timeout"],
    )
    def test_never_reach_logs_or_errors(
        self, siigo: FakeSiigo, caplog: pytest.LogCaptureFixture, reply: HttpAnswer | Exception
    ) -> None:
        caplog.set_level(logging.DEBUG)
        siigo.answers = [reply]
        shown = ""

        try:
            client.create_journal({"number": 1})
        except client.SiigoFailure as error:
            shown = f"{error!r} {error} {vars(error)}"

        assert "/v1/journals" in caplog.text
        for secret in (ACCESS_KEY, FIRST_TOKEN):
            assert secret not in caplog.text
            assert secret not in shown

    def test_a_refused_sign_in_hides_an_echoed_access_key(
        self, siigo: FakeSiigo, caplog: pytest.LogCaptureFixture
    ) -> None:
        caplog.set_level(logging.DEBUG)
        siigo.auth_answer = answer(400, {"Errors": [{"Code": "x", "Message": f"bad {ACCESS_KEY}"}]})

        with pytest.raises(SiigoError) as caught:
            client.create_journal({"number": 1})

        assert ACCESS_KEY not in f"{caught.value} {vars(caught.value)} {caplog.text}"

    def test_a_customers_document_number_is_not_logged(
        self, siigo: FakeSiigo, caplog: pytest.LogCaptureFixture
    ) -> None:
        caplog.set_level(logging.DEBUG)
        siigo.answers = [page_of()]

        client.find_customer(DOCUMENT_NUMBER)

        assert "GET /v1/customers answered 200" in caplog.text
        assert DOCUMENT_NUMBER not in caplog.text


class TestCreate:
    @pytest.mark.parametrize(
        ("create", "path"),
        [
            (client.create_journal, "/v1/journals"),
            (client.create_voucher, "/v1/vouchers"),
            (client.create_invoice, "/v1/invoices"),
        ],
    )
    def test_sends_the_payload_and_logs_the_document(
        self, siigo: FakeSiigo, caplog: pytest.LogCaptureFixture, create: Callable[..., Any], path: str
    ) -> None:
        caplog.set_level(logging.INFO)
        siigo.answers = [answer(201, {"id": "guid", "name": "DOC-1"})]

        assert create({"number": 1}, idempotency_key="transfer3875") == {"id": "guid", "name": "DOC-1"}

        sent = siigo.calls[0]
        assert (sent.method, sent.path, sent.body) == ("POST", path, {"number": 1})
        assert sent.headers["Idempotency-Key"] == "transfer3875"
        assert "Siigo created DOC-1" in caplog.text

    def test_sends_no_idempotency_key_unless_given(self, siigo: FakeSiigo) -> None:
        siigo.answers = [answer(201, {})]

        client.create_journal({"number": 1})

        assert "Idempotency-Key" not in siigo.calls[0].headers

    @pytest.mark.parametrize("key", ["", "with space", "transfer-1", "ñ1", "a" * 31, "line\n"])
    def test_refuses_a_key_siigo_would_not_accept(self, siigo: FakeSiigo, key: str) -> None:
        with pytest.raises(ValueError, match="idempotency key"):
            client.create_journal({"number": 1}, idempotency_key=key)

        assert siigo.sent == []

    def test_a_customers_name_is_not_logged(
        self, siigo: FakeSiigo, caplog: pytest.LogCaptureFixture
    ) -> None:
        caplog.set_level(logging.DEBUG)
        siigo.answers = [answer(201, {"id": "guid", "name": ["Ana", "Gómez"]})]

        assert client.create_customer({"identification": DOCUMENT_NUMBER})["id"] == "guid"

        assert "Gómez" not in caplog.text
        assert DOCUMENT_NUMBER not in caplog.text


class TestLookups:
    @pytest.mark.parametrize(
        ("find", "path", "key", "value", "near_match"),
        [
            (client.find_journal, "/v1/journals", "name", "CC-100-38", "CC-100-3875"),
            (client.find_customer, "/v1/customers", "identification", "900773756", "9007737561"),
            (client.get_product, "/v1/products", "code", "000452", "0004521"),
        ],
    )
    def test_return_only_the_exact_match(
        self, siigo: FakeSiigo, find: Callable[[str], Any], path: str, key: str, value: str, near_match: str
    ) -> None:
        siigo.answers = [page_of({key: near_match}, {key: value, "id": "right"}), page_of({key: near_match})]

        assert find(value) == {key: value, "id": "right"}
        assert find(value) is None

        url = urlsplit(siigo.calls[0].path)
        assert (siigo.calls[0].method, url.path) == ("GET", path)
        assert parse_qs(url.query) == {key: [value], "page": ["1"], "page_size": ["100"]}

    def test_read_the_next_page_before_answering_none(self, siigo: FakeSiigo) -> None:
        siigo.answers = [
            page_of({"name": "CC-100-10"}, total=2),
            page_of({"name": "CC-100-1"}, total=2),
            page_of({"name": "CC-100-10"}, total=2),
            page_of({"name": "CC-100-11"}, total=2),
        ]

        assert client.find_journal("CC-100-1") == {"name": "CC-100-1"}
        assert client.find_journal("CC-100-1") is None

        assert [parse_qs(urlsplit(call.path).query)["page"] for call in siigo.calls] == [["1"], ["2"]] * 2

    def test_the_pages_share_one_budget(self, siigo: FakeSiigo) -> None:
        siigo.seconds_per_request = 2
        siigo.answers = [page_of({"name": "other"}, total=9) for _ in range(9)]

        with pytest.raises(SiigoUnavailable):
            client.find_journal("CC-100-1", budget=5)

        assert [request.timeout for request in siigo.sent] == [5, 3, 1]

    @pytest.mark.parametrize(
        "reply",
        [answer(200, {}), answer(200, {"results": []}), answer(200, {"results": [1]}), page_of(total=3)],
        ids=["empty", "no pagination", "not objects", "missing results"],
    )
    def test_an_unreadable_answer_is_not_taken_as_absent(self, siigo: FakeSiigo, reply: HttpAnswer) -> None:
        siigo.answers = [reply]

        with pytest.raises(SiigoUnavailable):
            client.find_journal("CC-100-1")


class LocalSiigo(http.server.BaseHTTPRequestHandler):
    received: list[tuple[str, str, str | None, bytes]] = []

    def answer_request(self) -> None:
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        self.received.append((self.command, self.path, self.headers.get("Authorization"), body))
        status = {"/moved": 302, "/bad": 400}.get(self.path, 200)
        reply = json.dumps({"path": self.path, "city": "Popayán"}).encode()
        self.send_response(status)
        if status == 302:
            self.send_header("Location", "/elsewhere")
        self.send_header("Content-Length", str(len(reply)))
        self.end_headers()
        self.wfile.write(reply)

    do_GET = answer_request
    do_POST = answer_request

    def log_message(self, format: str, *args: Any) -> None:
        pass


@pytest.fixture
def local_siigo(monkeypatch: pytest.MonkeyPatch) -> Iterator[type[LocalSiigo]]:
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), LocalSiigo)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setattr(client, "BASE_URL", f"http://127.0.0.1:{server.server_port}")
    LocalSiigo.received.clear()
    yield LocalSiigo
    server.shutdown()
    server.server_close()


class TestHttp:
    def test_sends_json_and_returns_the_answer(self, local_siigo: type[LocalSiigo]) -> None:
        reply = real_request("POST", "/v1/journals", {"number": 1}, 5, {"Authorization": "Bearer t"})

        assert reply.status == 200
        assert json.loads(reply.body)["city"] == "Popayán"
        assert local_siigo.received == [("POST", "/v1/journals", "Bearer t", b'{"number": 1}')]

    def test_returns_an_error_status_with_its_body(self, local_siigo: type[LocalSiigo]) -> None:
        reply = real_request("GET", "/bad", None, 5, {})

        assert (reply.status, json.loads(reply.body)["path"]) == (400, "/bad")

    def test_does_not_follow_a_redirect(self, local_siigo: type[LocalSiigo]) -> None:
        reply = real_request("GET", "/moved", None, 5, {"Authorization": "Bearer t"})

        assert reply.status == 302
        assert [path for _, path, _, _ in local_siigo.received] == ["/moved"]

    def test_stops_reading_when_the_time_is_up(
        self, local_siigo: type[LocalSiigo], monkeypatch: pytest.MonkeyPatch
    ) -> None:
        clock = iter([0.0, 6.0])
        monkeypatch.setattr(client, "_now", lambda: next(clock))

        with pytest.raises(TimeoutError):
            real_request("GET", "/slow", None, 5, {})


class TestSmoke:
    @pytest.mark.parametrize(
        ("document_types", "exit_code", "result"),
        [
            ([{"id": 1}, {"id": 74172, "automatic_number": False}], 0, "passed"),
            ([{"id": 74172, "automatic_number": True}], 1, "manual numbering"),
            ([{"id": 1, "automatic_number": False}], 1, "not found"),
        ],
    )
    def test_checks_the_transfer_document_type(
        self,
        siigo: FakeSiigo,
        capsys: pytest.CaptureFixture[str],
        document_types: list[dict[str, Any]],
        exit_code: int,
        result: str,
    ) -> None:
        siigo.answers = [answer(200, document_types)]

        assert smoke.main() == exit_code

        assert result in capsys.readouterr().out
        assert [(call.method, call.path) for call in siigo.calls] == [("GET", "/v1/document-types?type=CC")]

    def test_reports_missing_credentials(self, capsys: pytest.CaptureFixture[str]) -> None:
        assert smoke.main() == 1
        assert "SiigoNotConfigured" in capsys.readouterr().out
