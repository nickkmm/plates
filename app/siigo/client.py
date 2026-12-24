from __future__ import annotations

import json
import logging
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Mapping
from dataclasses import dataclass, field
from http.client import HTTPException
from typing import Any

logger = logging.getLogger(__name__)

BASE_URL = "https://api.siigo.com"
INLINE_BUDGET_SECONDS = 5.0
BUTTON_BUDGET_SECONDS = 15.0
TOKEN_LIFETIME_SECONDS = 86_400.0
TOKEN_RENEWAL_MARGIN_SECONDS = 600.0
PAGE_SIZE = 100
RAW_ERROR_LIMIT = 2_000

_READ_CHUNK_BYTES = 65_536
_RETRYABLE_CLIENT_STATUSES = frozenset({408, 429})
_IDEMPOTENCY_KEY = re.compile(r"[A-Za-z0-9]{1,30}")
_PRINTABLE_TOKEN = re.compile(r"[!-~]+")

JsonObject = dict[str, Any]


class SiigoFailure(Exception):
    pass


class SiigoNotConfigured(SiigoFailure):
    def __init__(self) -> None:
        super().__init__("La integración con Siigo no está configurada")


class SiigoUnavailable(SiigoFailure):
    def __init__(self) -> None:
        super().__init__("Siigo no está disponible en este momento")


class SiigoError(SiigoFailure):
    def __init__(self, status: int, code: str, message: str, params: tuple[str, ...], raw: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.params = params
        self.raw = raw[:RAW_ERROR_LIMIT]


@dataclass(frozen=True)
class HttpAnswer:
    status: int
    body: str


@dataclass(frozen=True)
class _Credentials:
    username: str
    access_key: str = field(repr=False)
    partner_id: str


@dataclass(frozen=True)
class _CachedToken:
    value: str = field(repr=False)
    expires_at: float


class _Budget:
    def __init__(self, seconds: float) -> None:
        self._deadline = _now() + seconds

    def remaining(self) -> float:
        left = self._deadline - _now()
        if left <= 0:
            raise SiigoUnavailable
        return left


class _RefuseRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args: Any, **kwargs: Any) -> None:
        return None


_opener = urllib.request.build_opener(_RefuseRedirects)
_cached_token: _CachedToken | None = None


def _now() -> float:
    return time.monotonic()


def forget_token() -> None:
    global _cached_token
    _cached_token = None


def _read_until(response: Any, deadline: float) -> str:
    chunks: list[bytes] = []
    while chunk := response.read1(_READ_CHUNK_BYTES):
        chunks.append(chunk)
        if _now() >= deadline:
            raise TimeoutError
    return b"".join(chunks).decode("utf-8", errors="replace")


def _request(
    method: str, path: str, body: JsonObject | None, timeout: float, headers: Mapping[str, str]
) -> HttpAnswer:
    deadline = _now() + timeout
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(BASE_URL + path, data=data, headers=dict(headers), method=method)
    try:
        with _opener.open(request, timeout=timeout) as response:
            return HttpAnswer(response.status, _read_until(response, deadline))
    except urllib.error.HTTPError as error:
        with error:
            return HttpAnswer(error.code, _read_until(error, deadline))


def _exchange(
    method: str, path: str, body: JsonObject | None, budget: _Budget, headers: Mapping[str, str]
) -> HttpAnswer:
    timeout = budget.remaining()
    path_without_query = path.partition("?")[0]
    try:
        answer = _request(method, path, body, timeout, headers)
    except (OSError, HTTPException) as error:
        logger.warning("Siigo %s %s failed: %s", method, path_without_query, type(error).__name__)
        raise SiigoUnavailable from error
    logger.info("Siigo %s %s answered %s", method, path_without_query, answer.status)
    return answer


def _first_error(raw: str) -> JsonObject:
    try:
        payload = json.loads(raw)
    except ValueError:
        return {}
    errors = payload.get("Errors") if isinstance(payload, dict) else None
    first = errors[0] if isinstance(errors, list) and errors else None
    return first if isinstance(first, dict) else {}


def _error_from(answer: HttpAnswer, secret: str) -> SiigoError:
    raw = answer.body.replace(secret, "***")
    error = _first_error(raw)
    params = error.get("Params")
    return SiigoError(
        status=answer.status,
        code=str(error.get("Code") or ""),
        message=str(error.get("Message") or f"Siigo respondió con el estado {answer.status}"),
        params=tuple(str(param) for param in params) if isinstance(params, list) else (),
        raw=raw,
    )


def _parsed(answer: HttpAnswer, secret: str) -> Any:
    if 200 <= answer.status < 300:
        try:
            return json.loads(answer.body)
        except ValueError as error:
            raise SiigoUnavailable from error
    if answer.status >= 500 or answer.status in _RETRYABLE_CLIENT_STATUSES:
        raise SiigoUnavailable
    raise _error_from(answer, secret)


def _as_object(payload: Any) -> JsonObject:
    if not isinstance(payload, dict):
        raise SiigoUnavailable
    return payload


def _as_objects(payload: Any) -> list[JsonObject]:
    if not isinstance(payload, list) or not all(isinstance(entry, dict) for entry in payload):
        raise SiigoUnavailable
    return payload


def _credentials() -> _Credentials:
    values = [
        os.environ.get(name, "").strip()
        for name in ("SIIGO_USERNAME", "SIIGO_ACCESS_KEY", "SIIGO_PARTNER_ID")
    ]
    if not all(values):
        raise SiigoNotConfigured
    return _Credentials(*values)


def _sign_in(credentials: _Credentials, budget: _Budget) -> str:
    global _cached_token
    answer = _exchange(
        "POST",
        "/auth",
        {"username": credentials.username, "access_key": credentials.access_key},
        budget,
        {"Content-Type": "application/json", "Partner-Id": credentials.partner_id},
    )
    payload = _as_object(_parsed(answer, credentials.access_key))
    token = payload.get("access_token")
    if not isinstance(token, str) or not _PRINTABLE_TOKEN.fullmatch(token):
        raise SiigoUnavailable
    lifetime = payload.get("expires_in")
    if not isinstance(lifetime, int | float):
        lifetime = TOKEN_LIFETIME_SECONDS
    _cached_token = _CachedToken(token, _now() + lifetime)
    return token


def _token(credentials: _Credentials, budget: _Budget) -> str:
    if _cached_token and _cached_token.expires_at - _now() >= TOKEN_RENEWAL_MARGIN_SECONDS:
        return _cached_token.value
    return _sign_in(credentials, budget)


def _call(
    method: str, path: str, body: JsonObject | None, budget: _Budget, idempotency_key: str | None = None
) -> Any:
    credentials = _credentials()
    headers = {"Content-Type": "application/json", "Partner-Id": credentials.partner_id}
    if idempotency_key is not None:
        headers["Idempotency-Key"] = idempotency_key

    def send(token: str) -> HttpAnswer:
        return _exchange(method, path, body, budget, {**headers, "Authorization": f"Bearer {token}"})

    token = _token(credentials, budget)
    answer = send(token)
    if answer.status == 401:
        token = _sign_in(credentials, budget)
        answer = send(token)
    return _parsed(answer, token)


def _create_document(path: str, payload: JsonObject, budget: float, idempotency_key: str | None) -> JsonObject:
    if idempotency_key is not None and not _IDEMPOTENCY_KEY.fullmatch(idempotency_key):
        raise ValueError("an idempotency key is 1 to 30 ASCII letters and digits")
    document = _as_object(_call("POST", path, payload, _Budget(budget), idempotency_key))
    logger.info("Siigo created %s", document.get("name"))
    return document


def _find(path: str, key: str, value: str, budget_seconds: float) -> JsonObject | None:
    budget = _Budget(budget_seconds)
    page = seen = 0
    while True:
        page += 1
        query = urllib.parse.urlencode({key: value, "page": page, "page_size": PAGE_SIZE})
        payload = _as_object(_call("GET", f"{path}?{query}", None, budget))
        results = _as_objects(payload.get("results"))
        total = _as_object(payload.get("pagination")).get("total_results")
        if not isinstance(total, int):
            raise SiigoUnavailable
        match = next((result for result in results if result.get(key) == value), None)
        if match is not None:
            return match
        seen += len(results)
        if seen >= total:
            return None
        if not results:
            raise SiigoUnavailable


def create_journal(
    payload: JsonObject, *, idempotency_key: str | None = None, budget: float = BUTTON_BUDGET_SECONDS
) -> JsonObject:
    return _create_document("/v1/journals", payload, budget, idempotency_key)


def create_voucher(
    payload: JsonObject, *, idempotency_key: str | None = None, budget: float = BUTTON_BUDGET_SECONDS
) -> JsonObject:
    return _create_document("/v1/vouchers", payload, budget, idempotency_key)


def create_invoice(
    payload: JsonObject, *, idempotency_key: str | None = None, budget: float = BUTTON_BUDGET_SECONDS
) -> JsonObject:
    return _create_document("/v1/invoices", payload, budget, idempotency_key)


def create_customer(payload: JsonObject, *, budget: float = BUTTON_BUDGET_SECONDS) -> JsonObject:
    return _as_object(_call("POST", "/v1/customers", payload, _Budget(budget)))


def find_journal(name: str, *, budget: float = BUTTON_BUDGET_SECONDS) -> JsonObject | None:
    return _find("/v1/journals", "name", name, budget)


def find_customer(identification: str, *, budget: float = BUTTON_BUDGET_SECONDS) -> JsonObject | None:
    return _find("/v1/customers", "identification", identification, budget)


def get_product(code: str, *, budget: float = BUTTON_BUDGET_SECONDS) -> JsonObject | None:
    return _find("/v1/products", "code", code, budget)


def get_document_types(kind: str, *, budget: float = BUTTON_BUDGET_SECONDS) -> list[JsonObject]:
    query = urllib.parse.urlencode({"type": kind})
    return _as_objects(_call("GET", f"/v1/document-types?{query}", None, _Budget(budget)))
