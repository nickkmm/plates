"""Tests for the PUBLIC declaration API (app/declarations/public_api.py):
GET /api/public/declaration-form and POST /api/public/declarations.

Anonymous client with CSRF on (tests/api/conftest.py). The form builders and
the fixtures (uploads in a tmp dir, rolled-back database, TURNSTILE_BYPASS) are
those of the /declaracion tests, which post the same fields; the parsing rules
shared by both routes are tested there.
"""

from __future__ import annotations

import io
import time
from datetime import date

import psycopg.errors
import pytest

from app.declarations import antispam, service, submission
from app.declarations import repository as declarations_repository
from app.declarations.service import MAX_CARDS, SubmitResult
from app.orders import repository as orders_repository
from app.shared import normalize
from app.shared.api import MSG_INVALID_FIELDS
from app.web.app import app as flask_app
from tests.api._helpers import api_post
from tests.core.db._helpers import _insert_order, make_row
from tests.web.test_public_declaration import (  # noqa: F401 -- fixtures
    JPEG,
    PDF,
    _assert_security_headers,
    _card,
    _count,
    _files,
    _form,
    _photo,
    _suffixes,
    _token,
    _two_cards_form,
    enabled,
    uploads,
)

FORM_URL = "/api/public/declaration-form"
SUBMIT_URL = "/api/public/declarations"
RECEIVED = {"received": True}
KEYS = ("TURNSTILE_BYPASS", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY")


def post(client, data: dict, *, ip: str | None = None):
    headers = {"X-Real-IP": ip} if ip else {}
    return api_post(client, SUBMIT_URL, data=data, headers=headers, content_type="multipart/form-data")


def _assert_refused(resp, status: int, code: str, message: str) -> None:
    assert resp.status_code == status
    assert resp.get_json() == {"error": {"code": code, "message": message}}
    _assert_security_headers(resp)


def _field_errors(resp) -> dict[str, str]:
    assert resp.status_code == 400
    error = resp.get_json()["error"]
    assert (error["code"], error["message"]) == ("invalid_fields", MSG_INVALID_FIELDS)
    _assert_security_headers(resp)
    return error["fields"]


def _assert_nothing_stored(db_conn, directory) -> None:
    assert _count(db_conn, "declarations") == 0
    assert _files(directory) == []


def _junk(megabytes: int):
    return (io.BytesIO(b"z" * (megabytes * 1024 * 1024)), "relleno.bin")


@pytest.fixture
def turnstile(enabled, monkeypatch):  # noqa: F811
    """Turnstile really checked (no bypass), with both keys set."""
    monkeypatch.delenv("TURNSTILE_BYPASS")
    monkeypatch.setenv("TURNSTILE_SITE_KEY", "site")
    monkeypatch.setenv("TURNSTILE_SECRET_KEY", "secret")
    return enabled


class TestForm:
    def test_options_are_the_constants_with_a_valid_token(self, client, monkeypatch):
        for name in KEYS:
            monkeypatch.delenv(name, raising=False)
        monkeypatch.setenv("TURNSTILE_BYPASS", "1")
        resp = client.get(FORM_URL)
        assert resp.status_code == 200
        _assert_security_headers(resp)
        body = resp.get_json()
        token = body.pop("form_token")
        check = antispam.verify_form_token(token, str(flask_app.secret_key), now=lambda: time.time() + 10)
        assert check is antispam.TokenCheck.OK
        vehicle_types = [t for t in normalize.PLATE_TYPES if t != "ORNAMENTAL"]
        assert "ORNAMENTAL" not in body["vehicle_types"]
        assert body == {
            "turnstile_site_key": None,
            "document_types": list(normalize.DOCUMENT_TYPES),
            "reasons": list(normalize.DECLARATION_REASONS),
            "vehicle_types": vehicle_types,
            "max_plates_by_type": {t: normalize.max_plates_per_card(t) for t in vehicle_types},
            "max_cards": MAX_CARDS,
            "data_policy": {
                "title": service.DATA_POLICY_TITLE,
                "paragraph_1": service.DATA_POLICY_PARAGRAPH_1,
                "paragraph_2_parts": list(service.DATA_POLICY_PARAGRAPH_2_PARTS),
            },
            "marketing": {
                "statement": service.MARKETING_STATEMENT,
                "choice_yes": service.MARKETING_CHOICE_YES,
                "choice_no": service.MARKETING_CHOICE_NO,
            },
        }

    def test_the_site_key_comes_with_both_keys(self, client, turnstile):
        assert client.get(FORM_URL).get_json()["turnstile_site_key"] == "site"


class TestAvailability:
    @pytest.mark.parametrize("keys", [(), ("TURNSTILE_SITE_KEY",), ("TURNSTILE_SECRET_KEY",)])
    def test_503_without_both_keys(self, client, enabled, db_conn, monkeypatch, keys):  # noqa: F811
        for name in KEYS:
            monkeypatch.delenv(name, raising=False)
        for name in keys:
            monkeypatch.setenv(name, "x")
        _assert_refused(client.get(FORM_URL), 503, "unavailable", submission.ERR_UNAVAILABLE)
        _assert_refused(post(client, _form()), 503, "unavailable", submission.ERR_UNAVAILABLE)
        _assert_nothing_stored(db_conn, enabled)
        # the same words as the page, under the same conditions
        page = client.get("/declaracion")
        assert page.status_code == 503 and submission.ERR_UNAVAILABLE in page.get_data(as_text=True)


class TestAccepted:
    def test_two_cards_are_stored_pending_with_their_files(self, client, enabled, db_conn):  # noqa: F811
        resp = post(client, _two_cards_form(), ip="7.7.7.7")
        assert resp.status_code == 201 and resp.get_json() == RECEIVED
        _assert_security_headers(resp)
        with db_conn.cursor() as cur:
            cur.execute("SELECT * FROM declarations")
            (row,) = cur.fetchall()
        assert (row["status"], row["review_flags"], row["submitter_ip"]) == ("pending_review", [], "7.7.7.7")
        raw = row["submitted_data"]["raw"]
        assert raw["card_1_plate_number"] == "DEF45G"
        assert not {"signature", "form_token", "website"} & set(raw)
        cards = declarations_repository.list_declaration_cards(db_conn, row["id"])
        assert [card.plate_number for card in cards] == ["ABC123", "DEF45G"]
        stored = {row["declarant_signature_path"], row["declarant_id_front_path"], row["declarant_id_back_path"]}
        for card in cards:
            stored |= {card.card_front_path, card.card_back_path, card.used_plates_photo_path}
        assert stored == {path.name for path in _files(enabled)} and len(stored) == 9
        assert _count(db_conn, "customers") == 0 and _count(db_conn, "ownership_cards") == 0

    def test_flagged_and_honeypot_submissions_answer_the_same(self, client, enabled, db_conn):  # noqa: F811
        clean = post(client, _form(_card(0, plate_number="ZZZ999", transit_license="L-OK")))
        order_id = _insert_order(db_conn, order_number="R1", order_date=date.today(), requested_by="X")
        orders_repository.insert_plate(
            db_conn, order_id=order_id, row=make_row(plate_number="ABC123"), is_possible_duplicate=False,
        )
        db_conn.commit()
        flagged = post(client, _form())
        with db_conn.cursor() as cur:
            cur.execute("SELECT review_flags FROM declarations ORDER BY id")
            assert [row["review_flags"] for row in cur.fetchall()] == [[], ["plate_made_recently"]]
        files = _files(enabled)

        trapped = post(client, _form(website="http://spam.example"))
        assert _count(db_conn, "declarations") == 2 and _files(enabled) == files

        assert clean.status_code == flagged.status_code == trapped.status_code == 201
        assert clean.data == flagged.data == trapped.data
        assert dict(clean.headers) == dict(flagged.headers) == dict(trapped.headers)

    @pytest.mark.parametrize("reason", ["DETERIORO", "PÉRDIDA"])
    def test_a_plates_lost_card_needs_no_used_plates_photo(self, client, enabled, reason):  # noqa: F811
        resp = post(client, _form(_card(0, reason=reason, used_plates=None, plates_lost="1")))
        assert resp.status_code == 201
        assert _suffixes(enabled) == [".jpg"] * 4 + [".png"]

    def test_a_13_mb_body_is_accepted(self, client, enabled):  # noqa: F811
        assert post(client, _form(junk=_junk(13))).status_code == 201


class TestProtections:
    def test_missing_requested_with(self, client, enabled, db_conn):  # noqa: F811
        resp = client.post(SUBMIT_URL, data=_form(), content_type="multipart/form-data")
        assert resp.status_code == 403
        assert resp.get_json()["error"]["code"] == "missing_requested_with"
        _assert_security_headers(resp)
        _assert_nothing_stored(db_conn, enabled)

    @pytest.mark.parametrize("age", [None, "garbage", 0, 3 * 60 * 60])
    def test_bad_form_token(self, client, enabled, db_conn, age):  # noqa: F811
        token = _token(age=age) if isinstance(age, int) else age
        _assert_refused(post(client, _form(form_token=token)), 400, "invalid_form_token", submission.ERR_TOKEN)
        _assert_nothing_stored(db_conn, enabled)

    @pytest.mark.parametrize("success", [True, False])
    def test_turnstile_checks_the_real_ip(self, client, turnstile, db_conn, monkeypatch, success):
        seen = []
        monkeypatch.setattr(antispam, "_post", lambda url, data, timeout: seen.append(data) or {"success": success})
        resp = post(client, _form(**{"cf-turnstile-response": "tok"}), ip="203.0.113.9")
        assert seen == [{"secret": "secret", "response": "tok", "remoteip": "203.0.113.9"}]
        if success:
            assert resp.status_code == 201
        else:
            _assert_refused(resp, 400, "turnstile_failed", submission.ERR_TURNSTILE)
            _assert_nothing_stored(db_conn, turnstile)

    def test_rate_limit_counts_the_stored_submissions_of_the_ip(self, client, enabled, db_conn):  # noqa: F811
        assert post(client, _form(), ip="9.9.9.9").status_code == 201
        with db_conn.cursor() as cur:   # 19 recent ones from this IP
            cur.execute("SELECT * FROM declarations")
            row = cur.fetchone()
            columns = [c for c in row if c != "id"]
            names = ", ".join(columns)
            cur.execute(f"INSERT INTO declarations ({names}) SELECT {names} FROM declarations, generate_series(1, 18)")
        db_conn.commit()
        assert _count(db_conn, "declarations") == 19
        assert post(client, _form(), ip="9.9.9.9").status_code == 201   # the 20th
        files = _files(enabled)

        _assert_refused(post(client, _form(), ip="9.9.9.9"), 429, "rate_limited", submission.ERR_RATE_LIMIT)
        assert _count(db_conn, "declarations") == 20 and _files(enabled) == files
        assert post(client, _form(), ip="8.8.8.8").status_code == 201

    def test_a_body_over_40_mb(self, client, enabled, db_conn):  # noqa: F811
        _assert_refused(post(client, _form(junk=_junk(41))), 413, "payload_too_large", submission.ERR_TOO_LARGE)
        _assert_nothing_stored(db_conn, enabled)


_PLATE_FORMAT = "Tarjeta 1: La placa '12' no tiene el formato de CARRO PARTICULAR"


class TestFieldErrors:
    @pytest.mark.parametrize(("overrides", "field", "message"), [
        ({"acting_as": None}, "acting_as", "Debe indicar si actúa como propietario, poseedor o gestor."),
        ({"declarant_name": ""}, "declarant_name", "Falta el nombre del declarante."),
        ({"declarant_name": "Maria 2"}, "declarant_name", "El nombre del declarante no puede contener números."),
        ({"declarant_document_type": ""}, "declarant_document_type", "Falta el tipo de documento del declarante."),
        ({"declarant_document_type": "PASAPORTE"}, "declarant_document_type",
         "El tipo de documento del declarante no es válido."),
        ({"declarant_document_number": ""}, "declarant_document_number",
         "Falta el número de documento del declarante."),
        ({"declarant_address": ""}, "declarant_address", "Falta la dirección del declarante."),
        ({"declarant_neighborhood": ""}, "declarant_neighborhood", "Falta el barrio del declarante."),
        ({"declarant_municipality": ""}, "declarant_municipality", "Falta el municipio del declarante."),
        ({"declarant_phone": ""}, "declarant_phone", "Falta el teléfono del declarante."),
        ({"declarant_id_front": None}, "declarant_id_front", "Falta la foto de la cédula del declarante (frente)."),
        ({"declarant_id_back": None}, "declarant_id_back", "Falta la foto de la cédula del declarante (atrás)."),
        ({"signature": None}, "signature", "Falta la firma del declarante."),
        ({"accept_terms": None}, "accept_terms", "Debe aceptar los términos de la declaración."),
        ({"accept_data_policy": None}, "accept_data_policy", "Debe autorizar el tratamiento de datos personales."),
        ({"marketing_consent": "TAL VEZ"}, "marketing_consent",
         "Indique si autoriza el envío de información comercial."),
        ({"card_0_plate_number": ""}, "card_0_plate_number", "Tarjeta 1: Falta la placa."),
        ({"card_0_plate_number": "12"}, "card_0_plate_number", _PLATE_FORMAT),
        ({"card_0_transit_license": ""}, "card_0_transit_license", "Tarjeta 1: Falta la licencia de tránsito."),
        ({"card_0_vehicle_type": ""}, "card_0_vehicle_type", "Tarjeta 1: Falta el tipo de vehículo."),
        ({"card_0_vehicle_type": "BICICLETA"}, "card_0_vehicle_type",
         "Tarjeta 1: El tipo de vehículo no es válido."),
        ({"card_0_registered_in": ""}, "card_0_registered_in",
         "Tarjeta 1: Falta dónde está matriculado el vehículo."),
        ({"card_0_reason": "ROBO"}, "card_0_reason", "Tarjeta 1: El motivo debe ser DETERIORO o PÉRDIDA."),
        ({"card_0_plate_quantity": "abc"}, "card_0_plate_quantity",
         "Tarjeta 1: La cantidad de placas debe ser al menos 1."),
        ({"card_0_plate_quantity": "3"}, "card_0_plate_quantity", "Tarjeta 1: La cantidad de placas debe ser 1 o 2."),
        ({"card_0_vehicle_type": "MOTO PARTICULAR", "card_0_plate_number": "DEF45G", "card_0_plate_quantity": "2"},
         "card_0_plate_quantity", "Tarjeta 1: La cantidad de placas para este tipo de vehículo debe ser 1."),
        ({"card_0_front": None}, "card_0_front", "Tarjeta 1: Falta la foto de la tarjeta de propiedad (frente)."),
        ({"card_0_back": None}, "card_0_back", "Tarjeta 1: Falta la foto de la tarjeta de propiedad (atrás)."),
        ({"card_0_used_plates": None}, "card_0_used_plates", "Tarjeta 1: Falta la foto de la(s) placa(s) usada(s)."),
    ])
    def test_each_rule_under_its_field(self, client, enabled, db_conn, overrides, field, message):  # noqa: F811
        fields = _field_errors(post(client, _form(**overrides)))
        assert list(fields) == [field]
        assert fields[field].startswith(message) if message is _PLATE_FORMAT else fields[field] == message
        _assert_nothing_stored(db_conn, enabled)

    def test_every_bad_field_at_once_by_the_posted_index(self, client, enabled, db_conn):  # noqa: F811
        fields = _field_errors(post(client, _form(
            _card(0), _card(2, plate_number="abc 123", registered_in=""), declarant_phone="",
        )))
        assert fields == {
            "declarant_phone": "Falta el teléfono del declarante.",
            "card_2_registered_in": "Tarjeta 2: Falta dónde está matriculado el vehículo.",
            "card_2_plate_number": "Tarjeta 2: La placa ABC123 está repetida (ya aparece en la tarjeta 1).",
            "card_2_transit_license":
                "Tarjeta 2: La licencia de tránsito LIC-0001 está repetida (ya aparece en la tarjeta 1).",
        }
        _assert_nothing_stored(db_conn, enabled)

    def test_upload_errors_win_over_missing_ones(self, client, enabled, db_conn):  # noqa: F811
        big = JPEG + b"\x00" * (5 * 1024 * 1024)
        fields = _field_errors(post(client, _form(
            _card(0), _card(3, plate_number="DEF456", transit_license="L-2", back=_photo(big),
                            used_plates=_photo(PDF, "placas.jpg")),
            declarant_id_front=_photo(PDF, "cedula.jpg"), signature="data:image/png;base64,@@@",
        )))
        assert fields == {
            "declarant_id_front": "El archivo no es una foto válida (JPG, PNG o WebP): Cédula (frente).",
            "card_3_back": "La foto supera el tamaño máximo de 5 MB: Tarjeta 2 (atrás).",
            "card_3_used_plates": "El archivo no es una foto válida (JPG, PNG o WebP): Tarjeta 2 (placas usadas).",
            "signature": "Firma del declarante: La firma no tiene un formato válido.",
        }
        _assert_nothing_stored(db_conn, enabled)

    def test_no_cards(self, client, enabled, db_conn):  # noqa: F811
        data = {key: value for key, value in _form().items() if not key.startswith("card_")}
        assert _field_errors(post(client, data)) == {"cards": submission.ERR_NO_CARDS}
        _assert_nothing_stored(db_conn, enabled)

    def test_too_many_cards(self, client, enabled, db_conn):  # noqa: F811
        cards = [_card(i, plate_number=f"AB{i:04d}") for i in range(MAX_CARDS + 1)]
        assert _field_errors(post(client, _form(*cards))) == {"cards": submission.ERR_TOO_MANY_CARDS}
        _assert_nothing_stored(db_conn, enabled)

    def test_gestor(self, client, enabled, db_conn):  # noqa: F811
        resp = post(client, _form(acting_as=" gestor "))
        assert _field_errors(resp) == {"acting_as": submission.ERR_NOT_FOR_GESTOR}
        _assert_nothing_stored(db_conn, enabled)


class TestSaving:
    def test_one_unique_violation_is_retried(self, client, enabled, monkeypatch):  # noqa: F811
        calls = []

        def flaky(conn, inp):
            calls.append(inp)
            if len(calls) == 1:
                raise psycopg.errors.UniqueViolation("race")
            return SubmitResult(declaration_id=1, status="pending_review", flags=[])

        monkeypatch.setattr(submission, "submit_declaration", flaky)
        resp = post(client, _form())
        assert resp.status_code == 201 and resp.get_json() == RECEIVED
        assert len(calls) == 2

    @pytest.mark.parametrize(("error", "attempts"), [
        (psycopg.errors.UniqueViolation("secret internal detail"), 2), (RuntimeError("secret internal detail"), 1),
    ])
    def test_a_persistent_failure(self, client, enabled, db_conn, monkeypatch, caplog, error, attempts):  # noqa: F811
        calls = []

        def failing(conn, inp):
            calls.append(inp)
            raise error

        monkeypatch.setattr(submission, "submit_declaration", failing)
        _assert_refused(post(client, _form()), 500, "internal_error", submission.ERR_GENERIC)
        assert len(calls) == attempts
        assert "declaration submit failed" in caplog.text
        _assert_nothing_stored(db_conn, enabled)
