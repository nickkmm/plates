"""Declarations built the real way for the API and web tests.

Every public declaration is stored as pending_review (flags or not); an
"approved" one is submitted and then approved by the reviewer
(_submit_approved), so the conflicts and stages are real.
"""

from __future__ import annotations

import uuid
import zlib
from dataclasses import replace
from datetime import date

from app.customers import repository as customers_repository
from app.declarations import repository as declarations_repository
from app.declarations import service as decl
from app.orders import repository as orders_repository
from app.shared.models import ExtractedRow
from tests.core.test_declarations import (
    TODAY,
    _card,
    _fabricate,
    _gcard,
    _gestor_input,
    _input,
    _owner,
    _reviewer_id,
)

PNG = b"\x89PNG\r\n\x1a\n" + b"fake-png-body"
PDF = b"%PDF-1.4 fake pdf body"
JPEG = b"\xff\xd8\xff\xe0" + b"fake-jpeg-body"


def _submit(db_conn, inp=None) -> int:
    result = decl.submit_declaration(db_conn, inp or _input(), today=TODAY)
    return result.declaration_id


def _pending_recent(db_conn) -> int:
    _fabricate(db_conn, "ABC123", date(2026, 9, 1))
    return _submit(db_conn)


def _create_card(db_conn, owner_name: str, *, license_: str = "LIC-001", plate: str = "ABC123") -> int:
    owner_id = customers_repository.resolve_or_create_customer(db_conn, owner_name, type="CLIENTE")
    return customers_repository.create_ownership_card(db_conn, owner_id, transit_license=license_, plate_number=plate)


def _luis():
    return _owner(name="LUIS PEREZ", document_number="777")


def _three_cards_one_flagged(db_conn) -> int:
    """A GESTOR declaration with 3 cards (4 plates); only card 2 (DEF456) is
    held: it already exists under another owner."""
    _create_card(db_conn, "OTRO DUENO", license_="L2", plate="DEF456")
    cards = [
        _gcard("ABC123", "L1", plate_quantity=1),
        _gcard("DEF456", "L2", owner=_luis(), relation="POSEEDOR", reason="PÉRDIDA", plate_quantity=2),
        _gcard("GHI789", "L3", plate_quantity=1),
    ]
    declaration_id = _submit(db_conn, _gestor_input(cards=cards))
    record = declarations_repository.get_declaration(db_conn, declaration_id)
    assert record is not None and record.status == "pending_review"
    return declaration_id


def _status(db_conn, declaration_id: int) -> str:
    record = declarations_repository.get_declaration(db_conn, declaration_id)
    assert record is not None
    return record.status


def _make_order(db_conn, order_number: str = "7001") -> int:
    row = ExtractedRow(
        order_number=order_number, order_date=date(2026, 9, 2), requested_by="MARIA LOPEZ",
        plate_type="CARRO PARTICULAR",
    )
    return orders_repository.insert_order(db_conn, row=row, customer_id=None, created_by=None)


def _document_of(name: str) -> str:
    return str(1_000_000_000 + zlib.crc32(name.encode()) % 1_000_000_000)


def _submit_approved(db_conn, inp=None) -> int:
    """Submit (always pending) and approve it as the reviewer: the one helper
    every "approved declaration" fixture goes through."""
    declaration_id = _submit(db_conn, inp)
    decl.approve_declaration(db_conn, declaration_id, _reviewer_id(db_conn))
    assert _status(db_conn, declaration_id) == "approved"
    return declaration_id


def _approved(db_conn, name: str = "ANA APROBADA", plate: str = "AAA111") -> int:
    """An approved declaration whose only card is a DETERIORO (no notary step)."""
    return _submit_approved(db_conn, _input(
        declarant=_owner(name=name, document_number=_document_of(name)),
        cards=[_card(plate_number=plate, transit_license=f"L-{plate}")],
    ))


def _unflagged_pending(db_conn) -> int:
    """A clean declaration: pending_review with NO review flags."""
    declaration_id = _submit(db_conn)
    record = declarations_repository.get_declaration(db_conn, declaration_id)
    assert record is not None and record.status == "pending_review" and record.review_flags == []
    return declaration_id


def _attend(db_conn, declaration_id: int, order_number: str = "7001") -> int:
    order_id = _make_order(db_conn, order_number)
    declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
    return order_id


def _store(uploads, content: bytes, ext: str) -> str:
    name = f"{uuid.uuid4().hex}.{ext}"
    (uploads / name).write_bytes(content)
    return name


def _with_files(db_conn, uploads) -> tuple[int, dict[str, str]]:
    names = {
        "signature": _store(uploads, PNG, "png"),
        "notarized_pdf": _store(uploads, PDF, "pdf"),
    }
    inp = replace(
        _gestor_input(cards=[_gcard(reason="PÉRDIDA")]),
        signature_file=names["signature"],
    )
    declaration_id = _submit_approved(db_conn, inp)
    # The public form no longer takes a notarized PDF; the column stays for legacy
    # rows, so write it straight through to keep covering that download kind.
    with db_conn.cursor() as cur:
        cur.execute(
            "UPDATE declarations SET notarized_pdf_path = %s WHERE id = %s",
            (names["notarized_pdf"], declaration_id),
        )
    return declaration_id, names


def _with_photos(db_conn, uploads) -> tuple[int, int, dict[str, str]]:
    """An approved declaration with the cédula (front, back) and one DETERIORO
    card with its photo pair and its used-plates photo stored; returns
    (declaration id, card id, stored names)."""
    names = {
        "id_front": _store(uploads, JPEG, "jpg"), "id_back": _store(uploads, PNG, "png"),
        "card_front": _store(uploads, JPEG, "jpg"), "card_back": _store(uploads, JPEG, "jpg"),
        "used_plates": _store(uploads, PNG, "png"),
    }
    inp = replace(
        _input(cards=[_card(front_file=names["card_front"], back_file=names["card_back"],
                            used_plates_file=names["used_plates"])]),
        id_front_file=names["id_front"], id_back_file=names["id_back"],
    )
    declaration_id = _submit_approved(db_conn, inp)
    (card,) = declarations_repository.list_declaration_cards(db_conn, declaration_id)
    return declaration_id, card.id, names


def _loss_approved(db_conn, name: str = "LUISA PERDIDA", plate: str = "LLL111", **input_kw) -> int:
    """An approved declaration whose only card is a PÉRDIDA (awaiting the
    notarized copy until it is marked received)."""
    return _submit_approved(db_conn, _input(
        declarant=_owner(name=name, document_number=_document_of(name)),
        cards=[_card(plate_number=plate, transit_license=f"L-{plate}", reason="PÉRDIDA")],
        **input_kw,
    ))


def _record(db_conn, declaration_id: int) -> declarations_repository.DeclarationRecord:
    record = declarations_repository.get_declaration(db_conn, declaration_id)
    assert record is not None
    return record


def two_card_declaration(db_conn, *, gestor: bool = False, notarized: bool = True) -> int:
    """An approved declaration with two ownership cards: a CARRO
    PARTICULAR (ABC123, 2 plates, DETERIORO) and a MOTO PARTICULAR (KWD91G,
    PÉRDIDA). The PÉRDIDA card gates the order behind the notarized copy, so
    by default it is already marked received (`notarized=False` leaves it
    pending, to test the gate)."""
    specs = [
        ("ABC123", "LIC-1", {"reason": "DETERIORO", "plate_quantity": 2, "vehicle_brand": "MAZDA"}),
        ("KWD91G", "LIC-2", {"reason": "PÉRDIDA", "vehicle_type": "MOTO PARTICULAR",
                             "vehicle_brand": "HONDA"}),
    ]
    if gestor:
        inp = _gestor_input(cards=[_gcard(plate, licence, **kw) for plate, licence, kw in specs])
    else:
        inp = _input(cards=[_card(plate_number=plate, transit_license=licence, **kw)
                            for plate, licence, kw in specs])
    declaration_id = _submit_approved(db_conn, inp)
    if notarized:
        declarations_repository.set_declaration_notarized_received(db_conn, declaration_id, received_by=None)
    return declaration_id
