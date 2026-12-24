"""app/copy_uploads_to_bucket.py's referenced_keys against a real Postgres
(see tests/conftest.py's `db_conn`/`clean_db`)."""

from __future__ import annotations

from datetime import date

from app.copy_uploads_to_bucket import referenced_key_columns, referenced_keys
from app.declarations import repository as declarations_repository
from app.production import repository as production_repository
from tests.core.db._helpers import _insert_order

_DECLARANT = {"name": "ANA", "document_number": "123"}


def _key(n: int, ext: str = "png") -> str:
    return f"{n:032x}.{ext}"


def test_referenced_keys_reads_every_file_column(db_conn):
    declaration_id = declarations_repository.insert_declaration(
        db_conn, acting_as="PROPIETARIO", status="pending_review",
        submitted_data={"acting_as": "PROPIETARIO", "declarant": _DECLARANT, "cards": []},
    )
    card_id = declarations_repository.insert_declaration_card(
        db_conn, declaration_id, position=0, reason="DETERIORO", plate_quantity=1,
        plate_number="ABC123", transit_license="LIC-1", owner_data=_DECLARANT,
    )
    # A second card with every file column NULL: NULLs are never returned.
    declarations_repository.insert_declaration_card(
        db_conn, declaration_id, position=1, reason="DETERIORO", plate_quantity=1,
        plate_number="DEF456", transit_license="LIC-2", owner_data=_DECLARANT,
    )
    with db_conn.cursor() as cur:
        cur.execute(
            "UPDATE declarations SET declarant_signature_path = %s, declarant_id_front_path = %s, "
            "declarant_id_back_path = %s, notarized_pdf_path = %s WHERE id = %s",
            (_key(1), _key(2, "jpg"), _key(3, "jpg"), _key(4, "pdf"), declaration_id),
        )
        cur.execute(
            "UPDATE declaration_cards SET card_front_path = %s, card_back_path = %s, "
            "used_plates_photo_path = %s WHERE id = %s",
            (_key(5, "jpg"), _key(6, "jpg"), _key(7), card_id),
        )
    order_id = _insert_order(db_conn, order_number="9001", order_date=date(2026, 9, 1), requested_by="PEDRO")
    production_repository.insert_delivery(
        db_conn, order_id, received_by_name="LUIS", received_by_document=None, signature_key=_key(8), user_id=None,
    )
    assert production_repository.void_active_delivery(db_conn, order_id, user_id=None)

    db_conn.execute(
        "WITH customer AS (INSERT INTO customers (name) VALUES ('GESTORIA A') RETURNING id), "
        "pedido AS (INSERT INTO customer_pedidos (customer_id, created_by, status) "
        "SELECT customer.id, (SELECT min(id) FROM users), 'open' FROM customer RETURNING id), "
        "line AS (INSERT INTO customer_pedido_lines (customer_pedido_id, line_type, plate_type) "
        "SELECT id, 'placa', 'CARRO PARTICULAR' FROM pedido RETURNING id) "
        "INSERT INTO customer_pedido_line_photos (customer_pedido_line_id, side, file_name) "
        "SELECT id, 'front', %s FROM line",
        (_key(9, "jpg"),),
    )

    expected = {_key(1), _key(2, "jpg"), _key(3, "jpg"), _key(4, "pdf"),
                _key(5, "jpg"), _key(6, "jpg"), _key(7), _key(8), _key(9, "jpg")}
    assert referenced_keys(db_conn) == expected
    columns = referenced_key_columns(db_conn)
    assert columns[_key(8)] == ["order_deliveries.signature_key"]
    assert columns[_key(7)] == ["declaration_cards.used_plates_photo_path"]
    assert columns[_key(9, "jpg")] == ["customer_pedido_line_photos.file_name"]
    assert None not in columns
