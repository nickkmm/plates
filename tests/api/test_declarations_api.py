"""Integration tests for the declarations API (app/declarations/api.py).

The contract under test, review endpoints:
- GET /api/declarations lists by stage (default to_review), reason and
  search, with the stage counts; GET /api/declarations/<id> is the detail of
  the staff screen; PATCH approves, rejects or marks / undoes the notarized
  copy with the service's rules, answering 409 with its message when it
  refuses (nothing written).
- declarations.review only: production gets 403; no token 401; the PATCH
  needs X-Requested-With.

File downloads:
- GET /api/declarations/<id>/files/<kind>, .../cards/<card_id>/photos/<side>,
  .../pdf and .../photos.zip serve the stored files, the generated PDF and
  the photos ZIP; a file name never comes from the URL.
- declarations.review opens everything; production.view alone opens only
  the cédula and card photos of a declaration linked to an order, and gets
  the same 404 not_found as an unknown declaration for everything else.
- No token: 401; neither permission: 403; every answer is Cache-Control: no-store.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

import io
import zipfile

import pytest

from app.customers import repository as customers_repository
from app.declarations import repository as declarations_repository
from app.declarations import service as decl
from app.production import repository as production_repository
from app.shared.timezones import utc_now
from tests.api._helpers import api_login
from tests.api.test_production_api import _assert_error, _custom_role_user
from tests.conftest import (
    PRODUCCION_PASSWORD,
    PRODUCCION_USERNAME,
    PUNTO_VENTA_PASSWORD,
    PUNTO_VENTA_USERNAME,
    TEST_PASSWORD,
    TEST_USERNAME,
)
from tests.core.test_declarations import (
    _card,
    _cards_of,
    _count,
    _gcard,
    _gestor_input,
    _input,
    _owner,
    _reviewer_id,
)
from tests.declaration_fixtures import (
    JPEG,
    PDF,
    PNG,
    _approved,
    _attend,
    _create_card,
    _loss_approved,
    _luis,
    _pending_recent,
    _record,
    _status,
    _store,
    _submit,
    _three_cards_one_flagged,
    _unflagged_pending,
    _with_files,
    _with_photos,
)

USERS = {
    "admin": (TEST_USERNAME, TEST_PASSWORD),
    "point_of_sale": (PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD),
    "production": (PRODUCCION_USERNAME, PRODUCCION_PASSWORD),
}
CARD_SIDES = (("front", "image/jpeg", JPEG), ("back", "image/jpeg", JPEG), ("used_plates", "image/png", PNG))
ID_PHOTOS = (("id_front", "image/jpeg", JPEG), ("id_back", "image/png", PNG))
FAKE_PDF = b"%PDF-1.4 generated"
LIST_URL = "/api/declarations"
XHR = {"X-Requested-With": "XMLHttpRequest"}


@pytest.fixture
def uploads(tmp_path, monkeypatch):
    monkeypatch.setenv("UPLOADS_DIR", str(tmp_path))
    return tmp_path


@pytest.fixture
def fake_pdf(monkeypatch):
    monkeypatch.setattr("app.declarations.api.build_declaration_pdf", lambda **_kw: FAKE_PDF)


def _login(client, user: str):
    assert api_login(client, *USERS[user]).status_code == 200
    return client


def _base(declaration_id: int) -> str:
    return f"/api/declarations/{declaration_id}"


def _full(db_conn, uploads, *, linked: bool = True) -> tuple[int, int, dict[str, str]]:
    """An approved declaration with every file stored (signature, notarized
    PDF, cédula and card photos), linked to an order unless `linked` is False;
    returns (declaration id, card id, stored names)."""
    declaration_id, card_id, names = _with_photos(db_conn, uploads)
    names["signature"] = _store(uploads, PNG, "png")
    names["notarized_pdf"] = _store(uploads, PDF, "pdf")
    with db_conn.cursor() as cur:
        cur.execute(
            "UPDATE declarations SET declarant_signature_path = %s, notarized_pdf_path = %s WHERE id = %s",
            (names["signature"], names["notarized_pdf"], declaration_id),
        )
    if linked:
        _attend(db_conn, declaration_id)
    db_conn.commit()
    return declaration_id, card_id, names


def _assert_file(resp, mimetype: str, body: bytes) -> None:
    assert (resp.status_code, resp.mimetype, resp.data) == (200, mimetype, body)
    assert resp.headers["Cache-Control"] == "no-store"
    assert resp.headers["X-Content-Type-Options"] == "nosniff"


def _all_urls(declaration_id: int, card_id: int) -> list[str]:
    base = _base(declaration_id)
    return [
        *(f"{base}/files/{kind}" for kind in ("signature", "notarized_pdf", "id_front", "id_back")),
        *(f"{base}/cards/{card_id}/photos/{side}" for side, _, _ in CARD_SIDES),
        f"{base}/pdf", f"{base}/photos.zip",
    ]


class TestFiles:
    @pytest.mark.parametrize("user", ["admin", "point_of_sale"])
    @pytest.mark.parametrize("kind,mimetype,body", [
        ("signature", "image/png", PNG), ("notarized_pdf", "application/pdf", PDF), *ID_PHOTOS,
    ])
    def test_reviewers_get_every_file(self, client, db_conn, uploads, user, kind, mimetype, body):
        declaration_id, _, _ = _full(db_conn, uploads, linked=False)
        resp = _login(client, user).get(f"{_base(declaration_id)}/files/{kind}")
        _assert_file(resp, mimetype, body)
        assert "attachment" not in resp.headers.get("Content-Disposition", "")

    @pytest.mark.parametrize("kind,mimetype,body", ID_PHOTOS)
    def test_production_gets_the_cedula_photos_of_a_linked_declaration(
        self, client, db_conn, uploads, kind, mimetype, body,
    ):
        declaration_id, _, _ = _full(db_conn, uploads)
        _assert_file(_login(client, "production").get(f"{_base(declaration_id)}/files/{kind}"), mimetype, body)

    def test_unknown_kind_or_declaration_or_missing_file_is_404(self, client, db_conn, uploads):
        declaration_id, _, names = _full(db_conn, uploads)
        _login(client, "admin")
        _assert_error(client.get(f"{_base(declaration_id)}/files/foo"), 404, "not_found")
        _assert_error(client.get(f"{_base(999999)}/files/signature"), 404, "not_found")
        (uploads / names["signature"]).unlink()
        _assert_error(client.get(f"{_base(declaration_id)}/files/signature"), 404, "not_found")

    def test_no_stored_file_is_404(self, client, db_conn, uploads):
        declaration_id, _, _ = _full(db_conn, uploads)
        with db_conn.cursor() as cur:
            cur.execute("UPDATE declarations SET declarant_id_front_path = NULL WHERE id = %s", (declaration_id,))
        db_conn.commit()
        _assert_error(_login(client, "admin").get(f"{_base(declaration_id)}/files/id_front"), 404, "not_found")


class TestCardPhotos:
    @pytest.mark.parametrize("user", ["admin", "point_of_sale", "production"])
    @pytest.mark.parametrize("side,mimetype,body", CARD_SIDES)
    def test_each_side_of_a_linked_declaration(self, client, db_conn, uploads, user, side, mimetype, body):
        declaration_id, card_id, _ = _full(db_conn, uploads)
        resp = _login(client, user).get(f"{_base(declaration_id)}/cards/{card_id}/photos/{side}")
        _assert_file(resp, mimetype, body)

    def test_unknown_side_or_a_card_of_another_declaration_is_404(self, client, db_conn, uploads):
        declaration_id, card_id, _ = _full(db_conn, uploads)
        other_id, other_card_id, _ = _full(db_conn, uploads)
        _login(client, "admin")
        base = _base(declaration_id)
        _assert_error(client.get(f"{base}/cards/{card_id}/photos/foo"), 404, "not_found")
        _assert_error(client.get(f"{base}/cards/{other_card_id}/photos/front"), 404, "not_found")
        _assert_error(client.get(f"{_base(other_id)}/cards/{card_id}/photos/front"), 404, "not_found")
        _assert_error(client.get(f"{base}/cards/999999/photos/front"), 404, "not_found")
        _assert_error(client.get(f"{_base(999999)}/cards/{card_id}/photos/front"), 404, "not_found")

    def test_a_missing_photo_file_is_404(self, client, db_conn, uploads):
        declaration_id, card_id, names = _full(db_conn, uploads)
        (uploads / names["card_back"]).unlink()
        resp = _login(client, "production").get(f"{_base(declaration_id)}/cards/{card_id}/photos/back")
        _assert_error(resp, 404, "not_found")


class TestPdf:
    @pytest.mark.parametrize("user", ["admin", "point_of_sale"])
    def test_approved_declaration_downloads_an_attachment(self, client, db_conn, uploads, fake_pdf, user):
        declaration_id, _, _ = _full(db_conn, uploads)
        resp = _login(client, user).get(f"{_base(declaration_id)}/pdf")
        _assert_file(resp, "application/pdf", FAKE_PDF)
        assert resp.headers["Content-Disposition"] == f"attachment; filename=declaracion-{declaration_id}.pdf"

    def test_the_real_generator_returns_a_pdf(self, client, db_conn, uploads):
        declaration_id, _, _ = _with_photos(db_conn, uploads)
        db_conn.commit()
        resp = _login(client, "admin").get(f"{_base(declaration_id)}/pdf")
        assert resp.status_code == 200 and resp.data.startswith(b"%PDF-")

    def test_pending_declaration_is_404_pdf_not_available(self, client, db_conn):
        pending_id = _unflagged_pending(db_conn)
        db_conn.commit()
        error = _assert_error(_login(client, "admin").get(f"{_base(pending_id)}/pdf"), 404, "pdf_not_available")
        assert error["message"] == "El PDF solo está disponible para declaraciones aprobadas."

    def test_unknown_declaration_is_404(self, client, clean_db):
        _assert_error(_login(client, "admin").get(f"{_base(999999)}/pdf"), 404, "not_found")


class TestPhotosZip:
    def test_zip_is_an_attachment_with_every_photo(self, client, db_conn, uploads):
        declaration_id, _, _ = _full(db_conn, uploads)
        resp = _login(client, "point_of_sale").get(f"{_base(declaration_id)}/photos.zip")
        assert resp.status_code == 200 and resp.mimetype == "application/zip"
        assert resp.headers["Content-Disposition"] == f"attachment; filename=declaracion-{declaration_id}-fotos.zip"
        assert resp.headers["Cache-Control"] == "no-store"
        assert resp.headers["X-Content-Type-Options"] == "nosniff"
        with zipfile.ZipFile(io.BytesIO(resp.data)) as archive:
            assert sorted(archive.namelist()) == [
                "cedula-atras.png", "cedula-frente.jpg", "tarjeta-1-ABC123-atras.jpg",
                "tarjeta-1-ABC123-frente.jpg", "tarjeta-1-ABC123-placas-usadas.png",
            ]

    def test_zip_skips_a_missing_file(self, client, db_conn, uploads):
        declaration_id, _, names = _full(db_conn, uploads)
        (uploads / names["card_back"]).unlink()
        resp = _login(client, "admin").get(f"{_base(declaration_id)}/photos.zip")
        assert resp.status_code == 200
        with zipfile.ZipFile(io.BytesIO(resp.data)) as archive:
            assert sorted(archive.namelist()) == [
                "cedula-atras.png", "cedula-frente.jpg", "tarjeta-1-ABC123-frente.jpg",
                "tarjeta-1-ABC123-placas-usadas.png",
            ]
            assert archive.read("cedula-frente.jpg") == JPEG and archive.read("tarjeta-1-ABC123-placas-usadas.png") == PNG

    def test_no_photo_left_or_unknown_declaration_is_404(self, client, db_conn, uploads):
        declaration_id, _, names = _full(db_conn, uploads)
        for name in ("id_front", "id_back", "card_front", "card_back", "used_plates"):
            (uploads / names[name]).unlink()
        _login(client, "admin")
        _assert_error(client.get(f"{_base(declaration_id)}/photos.zip"), 404, "not_found")
        _assert_error(client.get(f"{_base(999999)}/photos.zip"), 404, "not_found")


class TestAccess:
    def test_production_gets_404_for_everything_of_an_unlinked_declaration(self, client, db_conn, uploads):
        declaration_id, card_id, _ = _full(db_conn, uploads, linked=False)
        _login(client, "production")
        for url in _all_urls(declaration_id, card_id):
            _assert_error(client.get(url), 404, "not_found")

    def test_production_gets_404_for_the_private_files_of_a_linked_declaration(
        self, client, db_conn, uploads, fake_pdf,
    ):
        declaration_id, _, _ = _full(db_conn, uploads)
        base = _base(declaration_id)
        _login(client, "production")
        for url in (f"{base}/files/signature", f"{base}/files/notarized_pdf", f"{base}/pdf", f"{base}/photos.zip"):
            _assert_error(client.get(url), 404, "not_found")

    def test_production_gets_not_found_for_a_pending_pdf(self, client, db_conn):
        pending_id = _unflagged_pending(db_conn)
        db_conn.commit()
        _assert_error(_login(client, "production").get(f"{_base(pending_id)}/pdf"), 404, "not_found")

    def test_no_token_is_401(self, client, db_conn, uploads):
        declaration_id, card_id, _ = _full(db_conn, uploads)
        for url in _all_urls(declaration_id, card_id):
            _assert_error(client.get(url), 401, "not_authenticated")

    def test_neither_permission_is_403(self, client, db_conn, uploads):
        declaration_id, card_id, _ = _full(db_conn, uploads)
        _custom_role_user(db_conn, ("inventory.manage",))
        _login(client, "point_of_sale")
        for url in _all_urls(declaration_id, card_id):
            _assert_error(client.get(url), 403, "forbidden")

    def test_a_role_with_only_production_view_follows_the_production_rule(self, client, db_conn, uploads):
        declaration_id, card_id, _ = _full(db_conn, uploads)
        _custom_role_user(db_conn, ("production.view",))
        _login(client, "point_of_sale")
        base = _base(declaration_id)
        _assert_file(client.get(f"{base}/files/id_front"), "image/jpeg", JPEG)
        _assert_file(client.get(f"{base}/cards/{card_id}/photos/front"), "image/jpeg", JPEG)
        _assert_error(client.get(f"{base}/files/signature"), 404, "not_found")

def _patch(client, declaration_id: int, body):
    return client.patch(_base(declaration_id), json=body, headers=XHR)


def _ok(resp) -> dict:
    assert resp.status_code == 200, resp.get_json()
    assert resp.headers["Cache-Control"] == "no-store"
    return resp.get_json()


def _rejected(db_conn, name: str = "RITA RECHAZADA", plate: str = "RRR111") -> int:
    declaration_id = _submit(db_conn, _input(
        declarant=_owner(name=name), cards=[_card(plate_number=plate, transit_license=f"L-{plate}")],
    ))
    decl.reject_declaration(db_conn, declaration_id, _reviewer_id(db_conn), "datos falsos")
    return declaration_id


@pytest.fixture
def stages(db_conn) -> dict[str, int]:
    """One declaration per stage (committed): stage -> declaration id."""
    ids = {
        "to_review": _pending_recent(db_conn),
        "awaiting_notarization": _loss_approved(db_conn),
        "ready": _approved(db_conn),
        "attended": _approved(db_conn, name="BETO ATENDIDO", plate="BBB222"),
        "rejected": _rejected(db_conn),
    }
    _attend(db_conn, ids["attended"])
    db_conn.commit()
    return ids


def _ids(body: dict) -> list[int]:
    return [item["id"] for item in body["items"]]


class TestReviewList:
    def test_default_stage_is_to_review_with_every_count(self, client, stages):
        body = _ok(_login(client, "admin").get(LIST_URL))
        assert _ids(body) == [stages["to_review"]]
        assert body["counts"] == {
            "to_review": 1, "awaiting_notarization": 1, "ready": 1, "attended": 1, "rejected": 1, "all": 5,
        }

    @pytest.mark.parametrize("stage", ["to_review", "awaiting_notarization", "ready", "attended", "rejected"])
    def test_each_stage(self, client, stages, stage):
        body = _ok(_login(client, "point_of_sale").get(f"{LIST_URL}?stage={stage}"))
        assert _ids(body) == [stages[stage]]
        assert body["items"][0]["stage"] == stage

    def test_all_returns_every_declaration_pending_first(self, client, stages):
        body = _ok(_login(client, "admin").get(f"{LIST_URL}?stage=all"))
        assert sorted(_ids(body)) == sorted(stages.values())
        assert _ids(body)[0] == stages["to_review"]

    @pytest.mark.parametrize("reason", ["loss", "perdida", "PÉRDIDA"])
    def test_reason_loss_keeps_the_declarations_with_a_loss_card(self, client, stages, reason):
        body = _ok(_login(client, "admin").get(f"{LIST_URL}?stage=all&reason={reason}"))
        assert _ids(body) == [stages["awaiting_notarization"]]

    def test_reason_deterioration_and_all(self, client, stages):
        _login(client, "admin")
        body = _ok(client.get(f"{LIST_URL}?stage=all&reason=deterioration"))
        assert stages["awaiting_notarization"] not in _ids(body) and len(_ids(body)) == 4
        assert len(_ids(_ok(client.get(f"{LIST_URL}?stage=all&reason=all")))) == 5

    def test_search_filters_the_items_but_not_the_counts(self, client, stages):
        body = _ok(_login(client, "admin").get(f"{LIST_URL}?stage=all&q=luisa&reason=loss"))
        assert _ids(body) == [stages["awaiting_notarization"]]
        assert body["counts"]["all"] == 5 and body["counts"]["to_review"] == 1
        assert _ok(client.get(f"{LIST_URL}?stage=all&q=NOEXISTE"))["items"] == []

    @pytest.mark.parametrize("qs", ["stage=bogus", "reason=bogus", "stage=pending_review"])
    def test_unknown_filter_is_400(self, client, clean_db, qs):
        error = _assert_error(_login(client, "admin").get(f"{LIST_URL}?{qs}"), 400, "invalid_filter")
        assert "no es válido" in error["message"]

    def test_item_shape(self, client, db_conn):
        declaration_id = _three_cards_one_flagged(db_conn)
        db_conn.commit()
        (item,) = _ok(_login(client, "admin").get(LIST_URL))["items"]
        assert item.pop("created_at").startswith("20")
        assert "card_other_owner" in item.pop("review_flags")
        assert item == {
            "id": declaration_id, "stage": "to_review", "status": "pending_review", "acting_as": "GESTOR",
            "declarant": {"name": "GESTORIA SUR", "document_type": "NIT", "document_number": "900123456-8"},
            "cards": {
                "card_count": 3, "plate_total": 4, "plates": ["ABC123", "DEF456", "GHI789"],
                "plate_types": ["CARRO PARTICULAR", "CARRO PARTICULAR", "CARRO PARTICULAR"],
                "reasons": [{"reason": "PÉRDIDA", "count": 1}, {"reason": "DETERIORO", "count": 2}],
                "has_loss": True, "flagged_numbers": [2],
            },
            "attended_order": None,
        }

    def test_attended_order_of_an_attended_declaration(self, client, db_conn, stages):
        record = _record(db_conn, stages["attended"])
        assert record.production_order_id is not None
        body = _ok(_login(client, "admin").get(f"{LIST_URL}?stage=attended"))
        assert body["items"][0]["attended_order"] == {
            "id": record.production_order_id, "order_number": "7001",
            "production_status": production_repository.get_production_status(db_conn, record.production_order_id),
        }

    def test_one_order_lookup_for_the_whole_page(self, client, db_conn, stages, monkeypatch):
        calls: list[set[int]] = []
        real = production_repository.production_order_refs

        def spy(conn, ids):
            calls.append(set(ids))
            return real(conn, ids)

        monkeypatch.setattr(production_repository, "production_order_refs", spy)
        _ok(_login(client, "admin").get(f"{LIST_URL}?stage=all"))
        assert calls == [{_record(db_conn, stages["attended"]).production_order_id}]


DETAIL_KEYS = {
    "id", "status", "stage", "acting_as", "created_at", "review_flags", "accepted_data_policy_at",
    "accepts_marketing", "declarant", "gestor", "review_note", "reviewed_at", "reviewed_by", "cards", "files",
    "pdf_url", "photos_zip_url", "plate_total", "notarization", "attended_order",
}
CARD_KEYS = {
    "id", "number", "reason", "plate_quantity", "plate_number", "transit_license", "engine_number",
    "chassis_number", "vehicle_type", "registered_in", "vehicle_brand", "owner_relation", "owner",
    "review_flags", "flag_details", "plates_lost", "can_reassign", "customer", "ownership_card", "photos",
}


class TestReviewDetail:
    def test_pending_flagged_declaration(self, client, db_conn):
        declaration_id = _three_cards_one_flagged(db_conn)
        db_conn.commit()
        body = _ok(_login(client, "admin").get(_base(declaration_id)))
        assert set(body) == DETAIL_KEYS
        assert (body["status"], body["stage"], body["acting_as"]) == ("pending_review", "to_review", "GESTOR")
        assert body["declarant"]["name"] == "GESTORIA SUR" and body["declarant"]["municipality"] == "MEDELLÍN"
        assert body["gestor"] is None and body["reviewed_by"] is None and body["plate_total"] == 4
        assert body["pdf_url"] is None and body["attended_order"] is None
        assert body["notarization"] == {"needed": False, "received": False, "received_at": None, "received_by": None}
        cards = body["cards"]
        assert [c["number"] for c in cards] == [1, 2, 3] and all(set(c) == CARD_KEYS for c in cards)
        assert cards[1]["owner"]["name"] == "LUIS PEREZ" and cards[1]["owner_relation"] == "POSEEDOR"
        (detail,) = cards[1]["flag_details"]
        assert detail["flag"] == "card_other_owner" and detail["title"] and detail["lines"]
        assert "OTRO DUENO" in " ".join(detail["lines"])
        assert cards[0]["flag_details"] == cards[2]["flag_details"] == []
        assert [c["can_reassign"] for c in cards] == [False, True, False]
        assert all(c["customer"] is None and c["ownership_card"] is None for c in cards)

    def test_after_approval_flag_details_are_empty_and_the_links_are_set(self, client, db_conn):
        declaration_id = _three_cards_one_flagged(db_conn)
        rows = _cards_of(db_conn, declaration_id)
        db_conn.commit()
        _login(client, "admin")
        _ok(_patch(client, declaration_id, {"status": "approved", "reassign_card_ids": [rows[1].id]}))
        body = _ok(client.get(_base(declaration_id)))
        assert body["status"] == "approved" and body["pdf_url"] == f"{_base(declaration_id)}/pdf"
        assert body["gestor"]["name"] == "GESTORIA SUR"
        assert all(c["flag_details"] == [] and not c["can_reassign"] for c in body["cards"])
        assert body["cards"][1]["customer"]["name"] == "LUIS PEREZ"
        assert body["cards"][1]["ownership_card"]["plate_number"] == "DEF456"

    def test_file_and_photo_urls_only_for_stored_files(self, client, db_conn, uploads):
        declaration_id, card_id, _ = _full(db_conn, uploads)
        _login(client, "admin")
        base = _base(declaration_id)
        body = _ok(client.get(base))
        assert body["files"] == {kind: f"{base}/files/{kind}" for kind in ("signature", "notarized_pdf", "id_front", "id_back")}
        assert body["cards"][0]["photos"] == {
            side: f"{base}/cards/{card_id}/photos/{side}" for side in ("front", "back", "used_plates")
        }
        assert body["photos_zip_url"] == f"{base}/photos.zip"
        with db_conn.cursor() as cur:
            cur.execute(
                "UPDATE declarations SET declarant_signature_path = NULL, notarized_pdf_path = NULL, "
                "declarant_id_front_path = NULL, declarant_id_back_path = NULL WHERE id = %s", (declaration_id,),
            )
            cur.execute(
                "UPDATE declaration_cards SET card_front_path = NULL, card_back_path = NULL, "
                "used_plates_photo_path = NULL WHERE id = %s", (card_id,),
            )
        db_conn.commit()
        body = _ok(client.get(base))
        assert set(body["files"].values()) == {None}
        assert set(body["cards"][0]["photos"].values()) == {None}
        assert body["photos_zip_url"] is None

    def test_attended_detail_has_the_order(self, client, db_conn, stages):
        record = _record(db_conn, stages["attended"])
        body = _ok(_login(client, "admin").get(_base(stages["attended"])))
        assert body["stage"] == "attended"
        assert body["attended_order"]["id"] == record.production_order_id
        assert body["attended_order"]["order_number"] == "7001"

    def test_unknown_id_is_404(self, client, clean_db):
        _assert_error(_login(client, "admin").get(_base(999999)), 404, "not_found")


class TestReviewApprove:
    def test_clean_pending_is_approved_with_its_customer_and_card(self, client, db_conn, caplog):
        declaration_id = _unflagged_pending(db_conn)
        db_conn.commit()
        _login(client, "admin")
        with caplog.at_level("INFO"):
            body = _ok(_patch(client, declaration_id, {"status": "approved", "note": "  ok  "}))
        assert (body["status"], body["stage"], body["review_note"]) == ("approved", "ready", "ok")
        assert body["reviewed_by"] == TEST_USERNAME and body["reviewed_at"]
        (card,) = body["cards"]
        assert card["customer"]["name"] == "MARIA LOPEZ"
        assert card["ownership_card"] == {"id": card["ownership_card"]["id"], "plate_number": "ABC123", "transit_license": "LIC-001"}
        lines = [r.getMessage() for r in caplog.records if "declaration review" in r.getMessage()]
        assert lines == [f"declaration review: user={TEST_USERNAME} declaration_id={declaration_id} decision=approve"]

    def test_blank_note_is_stored_as_null(self, client, db_conn):
        declaration_id = _unflagged_pending(db_conn)
        db_conn.commit()
        body = _ok(_patch(_login(client, "point_of_sale"), declaration_id, {"status": "approved", "note": "  "}))
        assert body["review_note"] is None and body["reviewed_by"] == PUNTO_VENTA_USERNAME

    def test_card_of_another_owner_is_409_without_reassign_and_moves_with_it(self, client, db_conn):
        _create_card(db_conn, "OTRO DUENO")
        declaration_id = _submit(db_conn)
        (row,) = _cards_of(db_conn, declaration_id)
        db_conn.commit()
        customers_before = _count(db_conn, "customers")
        _login(client, "admin")
        error = _assert_error(_patch(client, declaration_id, {"status": "approved"}), 409, "review_conflict")
        assert "ya existe a nombre de otro cliente" in error["message"]
        assert _status(db_conn, declaration_id) == "pending_review"
        assert _count(db_conn, "customers") == customers_before
        assert all(r.customer_id is None for r in _cards_of(db_conn, declaration_id))

        body = _ok(_patch(client, declaration_id, {"status": "approved", "reassign_card_ids": [row.id]}))
        assert body["status"] == "approved"
        (row,) = _cards_of(db_conn, declaration_id)
        card = customers_repository.get_ownership_card(db_conn, row.ownership_card_id)
        assert card is not None and card.customer_id == row.customer_id
        assert customers_repository.get_customer(db_conn, row.customer_id).name == "MARIA LOPEZ"  # type: ignore[union-attr]

    def test_reassign_id_of_another_declaration_is_409(self, client, db_conn):
        other_id = _three_cards_one_flagged(db_conn)
        foreign = _cards_of(db_conn, other_id)[1].id
        declaration_id = _pending_recent(db_conn)
        db_conn.commit()
        resp = _patch(_login(client, "admin"), declaration_id, {"status": "approved", "reassign_card_ids": [foreign]})
        assert "no pertenece" in _assert_error(resp, 409, "review_conflict")["message"]
        assert _status(db_conn, declaration_id) == _status(db_conn, other_id) == "pending_review"


class TestRepeatedDocument:
    @pytest.fixture
    def declaration_id(self, client, db_conn) -> int:
        customers_repository.resolve_or_create_customer(
            db_conn, "MARIA LOPEZ RUIZ", type="CLIENTE", document_type="CÉDULA", document_number="1020304050",
        )
        declaration_id = _unflagged_pending(db_conn)
        db_conn.commit()
        _login(client, "admin")
        return declaration_id

    def test_it_says_whose_document_it_is(self, client, db_conn, declaration_id):
        error = _assert_error(
            _patch(client, declaration_id, {"status": "approved"}), 409, "customer_document_exists",
        )
        (customer,) = error["customers"]
        assert customer["name"] == "MARIA LOPEZ RUIZ"
        assert error["person"] == {"name": "MARIA LOPEZ", "document_number": "1020304050"}
        assert _status(db_conn, declaration_id) == "pending_review"

    @pytest.mark.parametrize("chosen, linked", [("MARIA LOPEZ RUIZ", "MARIA LOPEZ RUIZ"), (None, "MARIA LOPEZ")])
    def test_the_answer_approves_it(self, client, declaration_id, chosen, linked):
        choice = {"name": "MARIA LOPEZ", "document_number": "1020304050", "customer_name": chosen}
        body = _ok(_patch(client, declaration_id, {"status": "approved", "customer_choices": [choice]}))
        assert body["status"] == "approved"
        assert body["cards"][0]["customer"]["name"] == linked

    def test_a_person_can_be_created_under_the_company(self, client, db_conn, declaration_id):
        company_id = customers_repository.resolve_or_create_customer(
            db_conn, "FLOTA ANDINA SAS", type="EMPRESA", document_type="CÉDULA", document_number="1020304050",
        )
        db_conn.commit()
        choice = {"name": "MARIA LOPEZ", "document_number": "1020304050", "customer_name": None}
        error = _assert_error(_patch(client, declaration_id, {"status": "approved"}), 409, "customer_document_exists")
        assert [c["company"] for c in error["customers"]] == [{"id": company_id, "name": "FLOTA ANDINA SAS"}, None]

        other = {**choice, "parent_customer_id": company_id + 1000}
        body = {"status": "approved", "customer_choices": [other]}
        _assert_error(_patch(client, declaration_id, body), 409, "customer_document_exists")

        body = {"status": "approved", "customer_choices": [{**choice, "parent_customer_id": company_id}]}
        assert _ok(_patch(client, declaration_id, body))["status"] == "approved"
        created = customers_repository.get_customer_by_name(db_conn, "MARIA LOPEZ")
        assert created is not None
        assert (created.parent_customer_id, created.document_number) == (company_id, None)

    @pytest.mark.parametrize("choice", [
        "MARIA LOPEZ", {"name": "MARIA LOPEZ"}, {"name": 1, "document_number": "1", "customer_name": None},
    ])
    def test_a_malformed_answer_is_400(self, client, declaration_id, choice):
        body = {"status": "approved", "customer_choices": [choice]}
        _assert_error(_patch(client, declaration_id, body), 400, "invalid_body")


class TestReviewReject:
    def test_reject_with_note(self, client, db_conn, caplog):
        declaration_id = _three_cards_one_flagged(db_conn)
        db_conn.commit()
        _login(client, "admin")
        with caplog.at_level("INFO"):
            body = _ok(_patch(client, declaration_id, {"status": "rejected", "note": "x"}))
        assert (body["status"], body["stage"], body["review_note"]) == ("rejected", "rejected", "x")
        assert all(c["flag_details"] == [] for c in body["cards"])
        assert customers_repository.get_customer_by_name(db_conn, "GESTORIA SUR") is None
        assert any("decision=reject" in r.getMessage() for r in caplog.records)

    @pytest.mark.parametrize("body", [
        {"status": "rejected", "note": "   "}, {"status": "rejected", "note": ""}, {"status": "rejected"},
        {"status": "rejected", "note": None},
    ])
    def test_blank_or_missing_note_is_400_invalid_fields(self, client, db_conn, body):
        declaration_id = _pending_recent(db_conn)
        db_conn.commit()
        error = _assert_error(_patch(_login(client, "admin"), declaration_id, body), 400, "invalid_fields")
        assert error["fields"] == {"note": "Escribe una nota explicando el rechazo."}
        assert _status(db_conn, declaration_id) == "pending_review"


class TestAlreadyReviewed:
    @pytest.mark.parametrize("body", [{"status": "approved"}, {"status": "rejected", "note": "x"}])
    def test_reviewing_an_approved_or_rejected_declaration_is_409(self, client, db_conn, body):
        approved_id, rejected_id = _approved(db_conn), _rejected(db_conn)
        db_conn.commit()
        _login(client, "admin")
        for declaration_id, status in ((approved_id, "approved"), (rejected_id, "rejected")):
            error = _assert_error(_patch(client, declaration_id, body), 409, "review_conflict")
            assert "pendiente de revisión" in error["message"]
            assert _status(db_conn, declaration_id) == status


class TestReviewNotarized:
    def test_mark_second_mark_and_undo(self, client, db_conn, caplog):
        declaration_id = _loss_approved(db_conn)
        db_conn.commit()
        _login(client, "admin")
        with caplog.at_level("INFO"):
            body = _ok(_patch(client, declaration_id, {"notarized": True}))
        notarization = body["notarization"]
        assert notarization["needed"] and notarization["received"] and notarization["received_at"]
        assert notarization["received_by"] == TEST_USERNAME and body["stage"] == "ready"
        lines = [r.getMessage() for r in caplog.records if "declaration notarized" in r.getMessage()]
        assert lines == [f"declaration notarized: user={TEST_USERNAME} declaration_id={declaration_id} received=True"]

        second = _ok(_patch(_login(client, "point_of_sale"), declaration_id, {"notarized": True}))
        assert second["notarization"] == notarization

        undone = _ok(_patch(client, declaration_id, {"notarized": False}))
        assert undone["notarization"] == {"needed": True, "received": False, "received_at": None, "received_by": None}
        assert undone["stage"] == "awaiting_notarization"

    def test_undo_of_an_unmarked_declaration_changes_nothing(self, client, db_conn):
        declaration_id = _loss_approved(db_conn)
        db_conn.commit()
        body = _ok(_patch(_login(client, "admin"), declaration_id, {"notarized": False}))
        assert body["notarization"]["received"] is False

    def test_undo_after_attended_is_409(self, client, db_conn):
        declaration_id = _loss_approved(db_conn)
        decl.set_notarized(db_conn, declaration_id, None, received=True)
        _attend(db_conn, declaration_id)
        db_conn.commit()
        error = _assert_error(_patch(_login(client, "admin"), declaration_id, {"notarized": False}), 409, "notarization_conflict")
        assert error["message"] == "No se puede deshacer: esta declaración ya fue atendida por un pedido."
        assert _record(db_conn, declaration_id).notarized_received_at is not None

    @pytest.mark.parametrize("notarized", [True, False])
    def test_not_eligible_is_409(self, client, db_conn, notarized):
        ids = (_approved(db_conn), _pending_recent(db_conn))
        db_conn.commit()
        _login(client, "admin")
        for declaration_id in ids:
            error = _assert_error(_patch(client, declaration_id, {"notarized": notarized}), 409, "notarization_conflict")
            assert "requieren autenticación notarial" in error["message"]
            assert _record(db_conn, declaration_id).notarized_received_at is None


class TestReviewErrors:
    @pytest.mark.parametrize("body", [
        [], "approved", 5,
        {}, {"status": "approved", "notarized": True}, {"status": "approved", "nota": "x"},
        {"status": "pending_review"}, {"status": 1}, {"status": None},
        {"notarized": "yes"}, {"notarized": True, "note": "x"}, {"notarized": True, "reassign_card_ids": [1]},
        {"status": "rejected", "note": "x", "reassign_card_ids": [1]},
        {"status": "rejected", "note": 5},
        {"status": "approved", "reassign_card_ids": "1"}, {"status": "approved", "reassign_card_ids": [True]},
        {"status": "approved", "note": 5},
    ])
    def test_invalid_body_is_400_and_changes_nothing(self, client, db_conn, body):
        declaration_id = _unflagged_pending(db_conn)
        db_conn.commit()
        _assert_error(_patch(_login(client, "admin"), declaration_id, body), 400, "invalid_body")
        assert _status(db_conn, declaration_id) == "pending_review"

    def test_a_body_that_is_not_json_is_400(self, client, db_conn):
        declaration_id = _unflagged_pending(db_conn)
        db_conn.commit()
        resp = _login(client, "admin").patch(
            _base(declaration_id), data="status=approved", content_type="application/json", headers=XHR,
        )
        _assert_error(resp, 400, "invalid_body")

    def test_unknown_id_is_404(self, client, clean_db):
        _assert_error(_patch(_login(client, "admin"), 999999, {"status": "approved"}), 404, "not_found")

    def test_patch_without_requested_with_is_403(self, client, db_conn):
        declaration_id = _unflagged_pending(db_conn)
        db_conn.commit()
        resp = _login(client, "admin").patch(_base(declaration_id), json={"status": "approved"})
        _assert_error(resp, 403, "missing_requested_with")
        assert _status(db_conn, declaration_id) == "pending_review"

    def test_no_token_is_401(self, client, db_conn):
        declaration_id = _unflagged_pending(db_conn)
        db_conn.commit()
        _assert_error(client.get(LIST_URL), 401, "not_authenticated")
        _assert_error(client.get(_base(declaration_id)), 401, "not_authenticated")
        _assert_error(_patch(client, declaration_id, {"status": "approved"}), 401, "not_authenticated")

    def test_production_is_403_on_every_review_endpoint(self, client, db_conn):
        declaration_id = _unflagged_pending(db_conn)
        db_conn.commit()
        _login(client, "production")
        _assert_error(client.get(LIST_URL), 403, "forbidden")
        _assert_error(client.get(_base(declaration_id)), 403, "forbidden")
        _assert_error(_patch(client, declaration_id, {"status": "approved"}), 403, "forbidden")
        assert _status(db_conn, declaration_id) == "pending_review"


# Server behaviour the retired Jinja /declaraciones screen's tests covered
# and the API tests above did not.
class TestFromTheRetiredScreen:
    @pytest.mark.parametrize("term", [
        "GESTORIA", "900123456",            # the declarant
        "DEF456", "L3",                      # a non-first card's plate / licence
        "LUIS PEREZ", "777",                 # a card's own owner
    ])
    def test_search_finds_the_declaration_through_any_card(self, client, db_conn, term):
        declaration_id = _three_cards_one_flagged(db_conn)
        _pending_recent(db_conn)
        db_conn.commit()
        body = _ok(_login(client, "admin").get(f"{LIST_URL}?stage=all&q={term}"))
        assert _ids(body) == [declaration_id]

    def test_one_cards_query_for_the_whole_page(self, client, db_conn, monkeypatch):
        _pending_recent(db_conn)
        _three_cards_one_flagged(db_conn)
        db_conn.commit()
        calls: list[int] = []
        real = declarations_repository.list_cards_for_declarations

        def spy(conn, ids):
            calls.append(len(list(ids)))
            return real(conn, ids)

        monkeypatch.setattr(declarations_repository, "list_cards_for_declarations", spy)
        _ok(_login(client, "admin").get(f"{LIST_URL}?stage=all"))
        assert calls == [2]

    def test_point_of_sale_approves_every_card_with_reassign_and_is_the_reviewer(self, client, db_conn):
        declaration_id = _three_cards_one_flagged(db_conn)
        rows = _cards_of(db_conn, declaration_id)
        db_conn.commit()
        body = _ok(_patch(_login(client, "point_of_sale"), declaration_id, {
            "status": "approved", "note": "revisado en mostrador", "reassign_card_ids": [rows[1].id],
        }))
        assert (body["status"], body["reviewed_by"]) == ("approved", PUNTO_VENTA_USERNAME)
        assert body["gestor"]["name"] == "GESTORIA SUR"
        done = _cards_of(db_conn, declaration_id)
        assert all(r.customer_id and r.ownership_card_id for r in done)
        moved = customers_repository.get_ownership_card(db_conn, done[1].ownership_card_id)
        assert moved is not None and moved.customer_id == done[1].customer_id
        assert customers_repository.get_customer(db_conn, done[1].customer_id).name == "LUIS PEREZ"  # type: ignore[union-attr]

    def test_approval_is_all_or_nothing_and_names_the_card(self, client, db_conn):
        declaration_id = _three_cards_one_flagged(db_conn)
        db_conn.commit()
        before = customers_repository.get_ownership_card_by_transit_license(db_conn, "L2")
        customers_before = _count(db_conn, "customers")
        error = _assert_error(
            _patch(_login(client, "admin"), declaration_id, {"status": "approved"}), 409, "review_conflict",
        )
        assert "tarjeta 2 (placa DEF456)" in error["message"]
        assert _status(db_conn, declaration_id) == "pending_review"
        assert customers_repository.get_ownership_card_by_transit_license(db_conn, "L2") == before
        assert customers_repository.get_ownership_card_by_transit_license(db_conn, "L1") is None
        assert customers_repository.get_customer_by_name(db_conn, "GESTORIA SUR") is None
        assert _count(db_conn, "customers") == customers_before

    def test_only_the_ticked_card_moves_and_the_other_conflict_refuses_all(self, client, db_conn):
        _create_card(db_conn, "OTRO UNO", license_="L1", plate="ABC123")
        _create_card(db_conn, "OTRO DOS", license_="L2", plate="DEF456")
        declaration_id = _submit(db_conn, _gestor_input(cards=[_gcard("ABC123", "L1"), _gcard("DEF456", "L2", owner=_luis())]))
        rows = _cards_of(db_conn, declaration_id)
        db_conn.commit()
        resp = _patch(_login(client, "admin"), declaration_id, {"status": "approved", "reassign_card_ids": [rows[0].id]})
        assert "tarjeta 2 (placa DEF456)" in _assert_error(resp, 409, "review_conflict")["message"]
        assert all(r.customer_id is None for r in _cards_of(db_conn, declaration_id))

    def test_a_customer_type_conflict_is_409_in_spanish(self, client, db_conn):
        declaration_id = _unflagged_pending(db_conn)
        # Created after the submission: approve_declaration re-checks the customer's type.
        customers_repository.resolve_or_create_customer(db_conn, "MARIA LOPEZ", type="EMPRESA")
        db_conn.commit()
        error = _assert_error(
            _patch(_login(client, "admin"), declaration_id, {"status": "approved"}), 409, "review_conflict",
        )
        assert "ya existe con tipo EMPRESA" in error["message"]
        assert _status(db_conn, declaration_id) == "pending_review"

    def test_point_of_sale_rejects_and_is_the_reviewer(self, client, db_conn):
        declaration_id = _three_cards_one_flagged(db_conn)
        db_conn.commit()
        body = _ok(_patch(_login(client, "point_of_sale"), declaration_id, {"status": "rejected", "note": "datos falsos"}))
        assert (body["status"], body["review_note"], body["reviewed_by"]) == ("rejected", "datos falsos", PUNTO_VENTA_USERNAME)
        assert _record(db_conn, declaration_id).gestor_id is None
        assert all(r.customer_id is None and r.ownership_card_id is None for r in _cards_of(db_conn, declaration_id))
        assert customers_repository.get_customer_by_name(db_conn, "LUIS PEREZ") is None

    def test_point_of_sale_marks_the_notarized_copy(self, client, db_conn, uploads):
        declaration_id, _ = _with_files(db_conn, uploads)
        db_conn.commit()
        body = _ok(_patch(_login(client, "point_of_sale"), declaration_id, {"notarized": True}))
        assert body["notarization"]["received_by"] == PUNTO_VENTA_USERNAME

    def test_production_cannot_mark_the_notarized_copy(self, client, db_conn, uploads):
        declaration_id, _ = _with_files(db_conn, uploads)
        db_conn.commit()
        _assert_error(_patch(_login(client, "production"), declaration_id, {"notarized": True}), 403, "forbidden")
        assert _record(db_conn, declaration_id).notarized_received_at is None

    @pytest.fixture
    def calls(self, monkeypatch) -> list[dict]:
        recorded: list[dict] = []

        def fake(*, declaration, cards, signature_png, issued_at):
            recorded.append({"declaration": declaration, "cards": cards,
                             "signature_png": signature_png, "issued_at": issued_at})
            return FAKE_PDF

        monkeypatch.setattr("app.declarations.api.build_declaration_pdf", fake)
        return recorded

    def test_the_pdf_generator_gets_the_declaration_cards_signature_and_a_timestamp(
        self, client, db_conn, uploads, calls,
    ):
        declaration_id, _ = _with_files(db_conn, uploads)
        db_conn.commit()
        assert _login(client, "admin").get(f"{_base(declaration_id)}/pdf").status_code == 200
        (call,) = calls
        assert call["declaration"].id == declaration_id
        assert [c.id for c in call["cards"]] == [c.id for c in _cards_of(db_conn, declaration_id)]
        assert call["signature_png"] == PNG
        assert abs((utc_now() - call["issued_at"]).total_seconds()) < 60

    @pytest.mark.parametrize("mode", ["no_path", "missing_file", "traversal"])
    def test_the_pdf_signature_is_none_when_unavailable(self, client, db_conn, uploads, calls, mode):
        if mode == "no_path":
            declaration_id = _loss_approved(db_conn, signature_file=None)
        elif mode == "missing_file":
            declaration_id, names = _with_files(db_conn, uploads)
            (uploads / names["signature"]).unlink()
        else:
            (uploads.parent / "secret.png").write_bytes(PNG)
            declaration_id = _loss_approved(db_conn, signature_file="../secret.png")
        db_conn.commit()
        assert _login(client, "admin").get(f"{_base(declaration_id)}/pdf").status_code == 200
        assert calls[-1]["signature_png"] is None

    def test_a_rejected_declaration_has_no_pdf(self, client, db_conn, calls):
        declaration_id = _rejected(db_conn)
        db_conn.commit()
        _assert_error(_login(client, "admin").get(f"{_base(declaration_id)}/pdf"), 404, "pdf_not_available")
        assert calls == []

    def test_an_approved_deterioration_only_declaration_has_its_pdf_too(self, client, db_conn, calls):
        declaration_id = _approved(db_conn)
        db_conn.commit()
        resp = _login(client, "admin").get(f"{_base(declaration_id)}/pdf")
        assert resp.status_code == 200 and resp.mimetype == "application/pdf" and len(calls) == 1

    def test_a_traversal_looking_stored_name_is_never_served(self, client, db_conn, uploads):
        (uploads.parent / "secret.png").write_bytes(PNG)
        declaration_id = _submit(db_conn, _input(signature_file="../secret.png"))
        db_conn.commit()
        _assert_error(_login(client, "admin").get(f"{_base(declaration_id)}/files/signature"), 404, "not_found")

    def test_the_url_cannot_carry_a_file_name(self, client, db_conn, uploads):
        declaration_id, names = _with_files(db_conn, uploads)
        db_conn.commit()
        _login(client, "admin")
        assert client.get(f"{_base(declaration_id)}/files/{names['signature']}").status_code == 404
        assert client.get(f"{_base(declaration_id)}/files/..%2f..%2fetc%2fpasswd").status_code == 404
