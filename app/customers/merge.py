from __future__ import annotations

import psycopg
from psycopg.rows import DictRow

from app.customers import repository
from app.customers.repository import CustomerRecord
from app.customers.service import EDITABLE_FIELDS, CustomerNotFoundError, apply_type_rules
from app.shared.change_log import log_change

Connection = psycopg.Connection[DictRow]

MSG_SAME_CUSTOMER = "Elige dos clientes distintos para unirlos."
MSG_PARENTS = (
    "Uno de estos clientes pertenece a una empresa y el otro tiene personas a su nombre. "
    "Corrige eso en Clientes antes de unirlos."
)
_FILLED_FIELDS = tuple(name for name in EDITABLE_FIELDS if name not in ("name", "document_type", "document_number"))


class CustomerMergeRefusedError(ValueError):
    pass


def _merged_parent(conn: Connection, kept: CustomerRecord, merged: CustomerRecord) -> int | None:
    pair = {kept.id, merged.id}
    parents = (kept.parent_customer_id, merged.parent_customer_id)
    parent_id = next((parent for parent in parents if parent is not None and parent not in pair), None)
    members = {member.id for customer_id in pair for member in repository.list_members(conn, customer_id)} - pair
    if parent_id is not None and members:
        raise CustomerMergeRefusedError(MSG_PARENTS)
    return parent_id


def _filled(kept: CustomerRecord, merged: CustomerRecord) -> dict[str, str | None]:
    fields: dict[str, str | None] = {name: getattr(kept, name) or getattr(merged, name) for name in _FILLED_FIELDS}
    document = kept if kept.document_number else merged if merged.document_number else kept
    fields |= {"document_type": document.document_type, "document_number": document.document_number}
    return apply_type_rules(fields)


def merge_customers(conn: Connection, *, kept_id: int, merged_id: int, user_id: int) -> None:
    if kept_id == merged_id:
        raise CustomerMergeRefusedError(MSG_SAME_CUSTOMER)
    repository.lock_for_merge(conn, kept_id, merged_id)
    kept = repository.get_customer(conn, kept_id)
    merged = repository.get_customer(conn, merged_id)
    if kept is None or merged is None:
        raise CustomerNotFoundError(merged_id if merged is None else kept_id)
    if repository.has_portal_users(conn, merged_id):
        raise CustomerMergeRefusedError(
            f"{merged.name} tiene acceso al portal. Conserva ese cliente y une el otro a él."
        )
    parent_id = _merged_parent(conn, kept, merged)
    fields = _filled(kept, merged)

    repository.set_parent(conn, kept_id, None)
    repository.move_references(conn, kept_id=kept_id, merged_id=merged_id, changed_by=user_id)
    repository.set_parent(conn, kept_id, parent_id)
    repository.delete_merged(conn, kept_id=kept_id, merged_id=merged_id, changed_by=user_id)
    repository.update_customer(conn, kept_id, name=kept.name, **fields)
    for name, value in fields.items():
        if value != getattr(kept, name):
            log_change(conn, "customers", kept_id, name, getattr(kept, name), value, changed_by=user_id)
