"""Tests for the public declaration form's submission pipeline
(app/declarations/submission.py), through POST /api/public/declarations.

Two kinds of test live here: those with the `stub` fixture replace the service,
so they only see how the posted fields and files become a `DeclarationInput`;
`TestEndToEnd` and `TestPhotosReachTheStaffView` submit into the database. The
answers of the API itself are tested in test_public_declaration_api.py.
"""

from __future__ import annotations

import io

import pytest

from app.auth import repository
from app.customers import repository as customers_repository
from app.declarations import repository as declarations_repository
from app.declarations import submission
from app.declarations.service import MAX_CARDS, approve_declaration
from tests.api._helpers import api_login
from tests.conftest import TEST_PASSWORD, TEST_USERNAME
from tests.public_declaration_fixtures import (  # noqa: F401 -- fixtures
    JPEG,
    PDF,
    PNG,
    _assert_security_headers,
    _card,
    _count,
    _data_url,
    _files,
    _form,
    _photo,
    _suffixes,
    _two_cards_form,
    enabled,
    post,
    stub,
    uploads,
)


class TestParsing:
    """The POST fields become a DeclarationInput (the service stubbed)."""

    def test_owner_declarant_with_one_card(self, client, stub):  # noqa: F811
        resp = post(client, _form(
            _card(0, plate_quantity="2", vehicle_type="CARRO PARTICULAR"),
            # per-card owner fields (a hand-made post) are never read
            card_0_owner_name="Otro Dueno", card_0_owner_relation="DUEÑO",
        ), ip="7.7.7.7")
        assert resp.status_code == 201
        _assert_security_headers(resp)
        inp = stub.inp
        assert inp.acting_as == "PROPIETARIO"
        assert inp.declarant.name == "Maria Lopez" and inp.declarant.document_type == "CÉDULA"
        assert inp.declarant.phone == "3001112233" and inp.declarant.email == "maria@example.com"
        assert inp.submitter_ip == "7.7.7.7" and inp.accepted_terms is True
        assert inp.accepted_data_policy is True and inp.accepts_marketing is True
        assert len(inp.cards) == 1
        card = inp.cards[0]
        assert (card.plate_number, card.transit_license, card.engine_number) == ("ABC123", "LIC-0001", "MOT1")
        assert (card.chassis_number, card.vehicle_type) == ("CHA1", "CARRO PARTICULAR")
        assert (card.registered_in, card.vehicle_brand) == ("PALMIRA", "MAZDA")
        assert card.reason == "DETERIORO" and card.plate_quantity == 2
        assert card.owner is None and card.owner_relation == ""
        assert stub.submitted == [inp]

    def test_possessor_with_two_cards_of_different_types_in_index_order(self, client, stub):  # noqa: F811
        resp = post(client, _two_cards_form(acting_as="POSEEDOR"))
        assert resp.status_code == 201
        inp = stub.inp
        assert inp.acting_as == "POSEEDOR" and inp.declarant.name == "Maria Lopez"
        assert [c.plate_number for c in inp.cards] == ["ABC123", "DEF45G"]
        first, second = inp.cards
        assert (first.vehicle_type, second.vehicle_type) == ("CARRO PARTICULAR", "MOTO PARTICULAR")
        assert all(c.owner is None and c.owner_relation == "" for c in inp.cards)
        assert stub.submitted == [inp]

    def test_gestor_posted_by_hand_does_not_depend_on_the_rest_of_the_input(self, client, stub):  # noqa: F811
        resp = post(client, _form(acting_as="GESTOR", declarant_name=""))
        assert resp.status_code == 400
        assert resp.get_json()["error"]["fields"] == {"acting_as": submission.ERR_NOT_FOR_GESTOR}
        assert stub.validated == [] and stub.submitted == []

    def test_sparse_indices_are_read_in_numeric_order(self, client, stub):  # noqa: F811
        cards = [_card(i, plate_number=f"AAA{i:03d}") for i in (12, 2, 7, 0)]
        post(client, _form(*cards))
        assert [c.plate_number for c in stub.inp.cards] == ["AAA000", "AAA002", "AAA007", "AAA012"]

    def test_per_card_reasons_and_quantities(self, client, stub):  # noqa: F811
        post(client, _form(
            _card(0, reason="DETERIORO", plate_quantity="2"),
            _card(1, plate_number="DEF456", transit_license="L-2", reason="PÉRDIDA",
                  vehicle_type="MOTO PARTICULAR", plate_quantity="1"),
        ))
        a, b = stub.inp.cards
        assert (a.reason, a.plate_quantity) == ("DETERIORO", 2)
        assert (b.reason, b.plate_quantity) == ("PÉRDIDA", 1)
        # the used-plates photo is stored for both reasons
        assert a.used_plates_file is not None and b.used_plates_file is not None

    @pytest.mark.parametrize("raw", ["abc", "", "1.5", "9" * 5000])
    def test_garbage_quantity_becomes_zero_for_validation(self, client, stub, raw):  # noqa: F811
        post(client, _form(_card(0, plate_quantity=raw)))
        assert stub.inp.cards[0].plate_quantity == 0

    def test_missing_quantity_becomes_zero(self, client, stub):  # noqa: F811
        post(client, _form(_card(0, plate_quantity=None)))
        assert stub.inp.cards[0].plate_quantity == 0

    def test_values_are_stripped(self, client, stub):  # noqa: F811
        post(client, _form(_card(0, plate_number="  ABC123 "), declarant_name="  Maria Lopez  "))
        assert stub.inp.cards[0].plate_number == "ABC123"
        assert stub.inp.declarant.name == "Maria Lopez"

    def test_keys_that_are_not_card_fields_are_ignored(self, client, stub):  # noqa: F811
        extra = {"card_9999999_plate_number": "ZZZ999", "card_x_plate_number": "ZZZ999", "xcard_5_plate_number": "ZZZ999"}
        post(client, _form(**extra))
        assert [c.plate_number for c in stub.inp.cards] == ["ABC123"]

    def test_submitted_data_is_the_raw_form_without_blobs_and_plumbing(self, client, stub):  # noqa: F811
        post(client, _form(**{"cf-turnstile-response": "tok"}))
        raw = stub.inp.submitted_data
        for key in ("signature", "form_token", "website", "cf-turnstile-response"):
            assert key not in raw
        assert raw["declarant_name"] == "Maria Lopez" and raw["card_0_plate_number"] == "ABC123"

    def test_exactly_max_cards_is_accepted(self, client, stub):  # noqa: F811
        post(client, _form(*[_card(i, plate_number=f"AB{i:04d}") for i in range(MAX_CARDS)]))
        assert len(stub.inp.cards) == MAX_CARDS

    def test_huge_number_of_card_keys_is_rejected_early(self, client, stub):  # noqa: F811
        cards = [{f"card_{i}_plate_number": "X"} for i in range(MAX_CARDS + 50)]
        resp = post(client, _form(*cards))
        assert resp.status_code == 400
        assert stub.validated == []


class TestFiles:
    def test_signature_is_stored_once_and_named_on_the_input(self, client, stub, enabled):  # noqa: F811
        post(client, _two_cards_form())
        assert _suffixes(enabled).count(".png") == 1  # ONE signature for every card
        name = stub.inp.signature_file
        assert name is not None and (enabled / name).read_bytes() == PNG

    def test_a_posted_pdf_is_never_stored(self, client, stub, enabled):  # noqa: F811
        # A hand-made post may still send a file: it is ignored.
        post(client, _form(
            _card(0, reason="DETERIORO"),
            _card(1, plate_number="DEF456", reason="PÉRDIDA"),
            notarized_pdf=(io.BytesIO(PDF), "n.pdf"),
        ))
        assert ".pdf" not in _suffixes(enabled)
        assert not hasattr(stub.inp, "notarized_pdf_file")

    def test_photos_are_stored_and_named_on_the_input(self, client, stub, enabled):  # noqa: F811
        post(client, _two_cards_form())
        inp = stub.inp
        names = [inp.id_front_file, inp.id_back_file]
        for card in inp.cards:
            names += [card.front_file, card.back_file, card.used_plates_file]
        assert len(set(names)) == 8 and None not in names
        for name in names:
            assert name.endswith(".jpg") and (enabled / name).read_bytes() == JPEG

    def test_the_photo_type_comes_from_the_content_not_the_file_name(self, client, stub, enabled):  # noqa: F811
        resp = post(client, _form(_card(0, front=_photo(PNG, "foto.jpg"))))
        assert resp.status_code == 201
        assert stub.inp.cards[0].front_file.endswith(".png")

    @pytest.mark.parametrize("reason", ["DETERIORO", "PÉRDIDA"])
    def test_used_plates_photo_is_stored_whatever_the_reason(self, client, stub, enabled, reason):  # noqa: F811
        post(client, _form(_card(0, reason=reason)))
        name = stub.inp.cards[0].used_plates_file
        assert name is not None and (enabled / name).read_bytes() == JPEG

    def test_plates_lost_is_parsed_per_card(self, client, stub):  # noqa: F811
        post(client, _form(_card(0, plates_lost="1"), _card(1, plate_number="DEF456", transit_license="L-2")))
        assert [c.plates_lost for c in stub.inp.cards] == [True, False]

    def test_a_used_plates_photo_on_a_plates_lost_card_is_never_stored(self, client, stub, enabled):  # noqa: F811
        post(client, _form(_card(0, plates_lost="1")))
        assert stub.inp.cards[0].used_plates_file is None
        assert _suffixes(enabled) == [".jpg"] * 4 + [".png"]   # cédula x2, card x2, the signature

    def test_a_missing_used_plates_photo_is_left_unset_for_the_validator(self, client, stub):  # noqa: F811
        post(client, _form(_card(0, used_plates=None)))
        assert stub.inp.cards[0].used_plates_file is None

    def test_missing_photos_are_left_unset_for_the_validator(self, client, stub):  # noqa: F811
        post(client, _form(_card(0, front=None), declarant_id_back=None))
        assert stub.inp.cards[0].front_file is None and stub.inp.id_back_file is None

    def test_missing_signature_leaves_the_file_name_unset_for_the_validator(self, client, stub):  # noqa: F811
        resp = post(client, _form(signature=None))
        assert stub.inp.signature_file is None
        assert resp.status_code == 201  # the stub validator reports nothing


class TestDataPolicyParsing:
    @pytest.mark.parametrize(("value", "expected"), [("SI", True), ("NO", False)])
    def test_si_and_no_are_both_accepted_and_parsed(self, client, stub, value, expected):  # noqa: F811
        resp = post(client, _form(marketing_consent=value))
        assert resp.status_code == 201
        assert stub.inp.accepts_marketing is expected
        assert stub.inp.accepted_data_policy is True

    @pytest.mark.parametrize("value", [None, "", "MAYBE", "si", "SÍ", "1", "true"])
    def test_any_other_value_counts_as_unanswered(self, client, stub, value):  # noqa: F811
        post(client, _form(marketing_consent=value))
        assert stub.inp.accepts_marketing is None

    def test_missing_checkbox_is_not_accepted(self, client, stub):  # noqa: F811
        post(client, _form(accept_data_policy=None))
        assert stub.inp.accepted_data_policy is False

    def test_the_raw_copy_keeps_the_answers(self, client, stub):  # noqa: F811
        post(client, _form(marketing_consent="NO"))
        raw = stub.inp.submitted_data
        assert raw["accept_data_policy"] == "1" and raw["marketing_consent"] == "NO"


class TestLimits:
    def test_a_large_signature_is_accepted(self, client, stub, enabled):  # noqa: F811
        big = _data_url(PNG + b"\x01" * (190 * 1024))  # ~253 KB as base64
        assert len(big) > 250_000
        assert post(client, _two_cards_form(signature=big)).status_code == 201
        assert _suffixes(enabled).count(".png") == 1

    def test_the_limit_is_twenty_per_hour_per_ip(self, client, stub, monkeypatch):  # noqa: F811
        assert submission.MAX_SUBMISSIONS_PER_IP_PER_HOUR == 20
        monkeypatch.setattr(declarations_repository, "count_recent_by_ip", lambda conn, ip, since: 19)
        assert post(client, _form(), ip="9.9.9.9").status_code == 201  # the 20th is still allowed
        monkeypatch.setattr(declarations_repository, "count_recent_by_ip", lambda conn, ip, since: 20)
        assert post(client, _form(), ip="9.9.9.9").status_code == 429  # the 21st is not


def _only_declaration_id(db_conn) -> int:
    with db_conn.cursor() as cur:
        cur.execute("SELECT id FROM declarations")
        (row,) = cur.fetchall()
    return row["id"]


def _approve(db_conn, declaration_id: int) -> None:
    """What the point of sale does from the review screen (through the core)."""
    user = repository.get_user_by_username(db_conn, TEST_USERNAME)
    assert user is not None
    approve_declaration(db_conn, declaration_id, user.id)


class TestEndToEnd:
    """Full submissions into the database, approved like the review screen does."""

    def test_owner_with_one_card_is_stored_pending_and_creates_nothing(self, client, enabled, db_conn):  # noqa: F811
        resp = post(client, _form(), ip="7.7.7.7")
        assert resp.status_code == 201
        _assert_security_headers(resp)
        with db_conn.cursor() as cur:
            cur.execute("SELECT * FROM declarations")
            row = cur.fetchone()
        assert row["status"] == "pending_review" and row["review_flags"] == []
        assert row["submitter_ip"] == "7.7.7.7"
        # Nothing is created until the point of sale approves the declaration.
        assert customers_repository.get_customer_by_name(db_conn, "Maria Lopez") is None
        assert _count(db_conn, "customers") == 0 and _count(db_conn, "ownership_cards") == 0
        assert _suffixes(enabled).count(".png") == 1
        # the cédula and the card photos reach the database, each file once
        with db_conn.cursor() as cur:
            cur.execute("SELECT card_front_path, card_back_path FROM declaration_cards")
            card = cur.fetchone()
        stored = {p.name for p in _files(enabled)}
        photos = [row["declarant_id_front_path"], row["declarant_id_back_path"],
                  card["card_front_path"], card["card_back_path"]]
        assert None not in photos and len(set(photos)) == 4 and set(photos) <= stored
        # ... and approving it afterwards creates the customer and the card.
        _approve(db_conn, row["id"])
        customer = customers_repository.get_customer_by_name(db_conn, "Maria Lopez")
        assert customer is not None and customer.type == "CLIENTE"
        assert len(customers_repository.list_ownership_cards_for_customer(db_conn, customer.id)) == 1

    def test_person_with_two_cards_of_different_types_gets_one_customer_and_both_cards(
        self, client, enabled, db_conn,  # noqa: F811
    ):
        resp = post(client, _two_cards_form(acting_as="POSEEDOR"))
        assert resp.status_code == 201
        assert _count(db_conn, "declarations") == 1
        assert customers_repository.get_customer_by_name(db_conn, "Maria Lopez") is None   # pending: nothing created
        assert _count(db_conn, "ownership_cards") == 0
        _approve(db_conn, _only_declaration_id(db_conn))
        customer = customers_repository.get_customer_by_name(db_conn, "Maria Lopez")
        assert customer is not None and customer.type == "CLIENTE" and customer.document_relation == "POSEEDOR"
        cards = customers_repository.list_ownership_cards_for_customer(db_conn, customer.id)
        assert sorted(c.plate_number for c in cards) == ["ABC123", "DEF45G"]
        assert _count(db_conn, "customers") == 1
        assert _suffixes(enabled).count(".png") == 1  # one signature for the whole declaration

    def test_owner_fields_are_never_read(self, client, enabled, db_conn):  # noqa: F811
        post(client, _form(_card(0), card_0_owner_name="Otro Dueno", card_0_owner_relation="POSEEDOR"))
        assert customers_repository.get_customer_by_name(db_conn, "Otro Dueno") is None
        _approve(db_conn, _only_declaration_id(db_conn))
        assert customers_repository.get_customer_by_name(db_conn, "Otro Dueno") is None
        owner = customers_repository.get_customer_by_name(db_conn, "Maria Lopez")
        assert owner is not None and owner.document_relation == "DUEÑO"  # PROPIETARIO

    def test_loss_card_is_accepted_without_any_file(self, client, enabled, db_conn):  # noqa: F811
        resp = post(client, _form(_card(0), _card(1, plate_number="DEF456", reason="PÉRDIDA",
                                                  transit_license="L-2")))
        assert resp.status_code == 201
        assert _count(db_conn, "declarations") == 1
        with db_conn.cursor() as cur:
            cur.execute("SELECT notarized_pdf_path FROM declarations")
            assert cur.fetchone()["notarized_pdf_path"] is None
            cur.execute("SELECT reason FROM declaration_cards ORDER BY id")
            assert [r["reason"] for r in cur.fetchall()] == ["DETERIORO", "PÉRDIDA"]
        assert ".pdf" not in _suffixes(enabled)  # no notarized PDF; the signature and photos only

    @pytest.mark.parametrize("reason", ["DETERIORO", "PÉRDIDA"])
    def test_a_card_stores_the_used_plates_photo(self, client, enabled, db_conn, reason):  # noqa: F811
        resp = post(client, _form(_card(0, reason=reason)))
        assert resp.status_code == 201
        with db_conn.cursor() as cur:
            cur.execute("SELECT used_plates_photo_path FROM declaration_cards")
            stored = cur.fetchone()["used_plates_photo_path"]
        assert stored is not None and (enabled / stored).is_file()
        assert (enabled / stored).read_bytes() == JPEG

    @pytest.mark.parametrize("reason", ["DETERIORO", "PÉRDIDA"])
    def test_a_plates_lost_card_is_accepted_without_the_used_plates_photo(self, client, enabled, db_conn, reason):  # noqa: F811
        resp = post(client, _form(_card(0, reason=reason, used_plates=None, plates_lost="1")))
        assert resp.status_code == 201
        with db_conn.cursor() as cur:
            cur.execute("SELECT used_plates_photo_path FROM declaration_cards")
            assert cur.fetchone()["used_plates_photo_path"] is None
            cur.execute("SELECT submitted_data FROM declarations")
            assert cur.fetchone()["submitted_data"]["cards"][0]["plates_lost"] is True

    @pytest.mark.parametrize("value", ["SI", "NO"])
    def test_both_marketing_answers_are_stored(self, client, enabled, db_conn, value):  # noqa: F811
        assert post(client, _form(marketing_consent=value)).status_code == 201
        with db_conn.cursor() as cur:
            cur.execute("SELECT accepted_data_policy_at, accepts_marketing FROM declarations")
            row = cur.fetchone()
        assert row["accepted_data_policy_at"] is not None
        assert row["accepts_marketing"] is (value == "SI")


class TestPhotosReachTheStaffView:
    def test_a_real_submission_shows_the_cedula_and_every_card_photo_to_staff(
        self, client, test_credentials, enabled, db_conn,  # noqa: F811
    ):
        assert post(client, _two_cards_form()).status_code == 201
        declaration_id = _only_declaration_id(db_conn)
        assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
        detail = client.get(f"/api/declarations/{declaration_id}").get_json()
        base = f"/api/declarations/{declaration_id}"
        assert detail["files"]["id_front"] == f"{base}/files/id_front"
        assert detail["files"]["id_back"] == f"{base}/files/id_back"
        cards = {card["id"]: card for card in detail["cards"]}
        for card in declarations_repository.list_declaration_cards(db_conn, declaration_id):
            for side in ("front", "back"):
                url = f"{base}/cards/{card.id}/photos/{side}"
                assert cards[card.id]["photos"][side] == url
                assert client.get(url).data == JPEG
