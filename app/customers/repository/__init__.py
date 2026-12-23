"""SQL for the customers domain, one module per table.

    customers.py       -- customers reads/writes (Fase 2).
    ownership_cards.py -- ownership_cards ("tarjeta de propiedad") reads/writes
                          and the find_card_conflicts classifier.

See app/shared/db.py for the connection pool and the transaction contract
every function here follows (it receives an open `conn` and never commits or
rolls back itself). Every public name is re-exported below, explicitly (not
`import *`), so callers write `customers_repository.list_customers(conn)`.
"""

from __future__ import annotations

from app.customers.repository.customers import (
    CustomerRecord,
    CustomerRef,
    customers_with_document,
    find_customer,
    get_customer,
    get_customer_by_name,
    list_aliases,
    list_customers,
    list_members,
    list_parents,
    lock_customers,
    resolve_or_create_customer,
    set_parent,
    update_customer,
)
from app.customers.repository.merge import (
    CUSTOMER_REFERENCES,
    delete_merged,
    has_portal_users,
    lock_for_merge,
    move_references,
)
from app.customers.repository.ownership_cards import (
    CARD_LINK_EXCLUDED_CUSTOMER_TYPES,
    CARD_STATUS_DATA_MISMATCH,
    CARD_STATUS_NEW,
    CARD_STATUS_OTHER_OWNER,
    CARD_STATUS_SAME_CARD,
    CardLookup,
    OwnershipCardRecord,
    classify_card_lookup,
    create_ownership_card,
    find_card_conflicts,
    get_ownership_card,
    get_ownership_card_by_plate_number,
    get_ownership_card_by_transit_license,
    list_ownership_cards_for_customer,
    reassign_ownership_card,
    relink_plates,
    resolve_card_id_for_plate,
)

__all__ = [
    "CARD_LINK_EXCLUDED_CUSTOMER_TYPES",
    "CARD_STATUS_DATA_MISMATCH",
    "CARD_STATUS_NEW",
    "CARD_STATUS_OTHER_OWNER",
    "CARD_STATUS_SAME_CARD",
    "CUSTOMER_REFERENCES",
    "CardLookup",
    "CustomerRecord",
    "CustomerRef",
    "OwnershipCardRecord",
    "classify_card_lookup",
    "create_ownership_card",
    "customers_with_document",
    "delete_merged",
    "find_card_conflicts",
    "find_customer",
    "get_customer",
    "get_customer_by_name",
    "get_ownership_card",
    "get_ownership_card_by_plate_number",
    "get_ownership_card_by_transit_license",
    "has_portal_users",
    "list_aliases",
    "list_customers",
    "list_members",
    "list_ownership_cards_for_customer",
    "list_parents",
    "lock_customers",
    "lock_for_merge",
    "move_references",
    "reassign_ownership_card",
    "relink_plates",
    "resolve_card_id_for_plate",
    "resolve_or_create_customer",
    "set_parent",
    "update_customer",
]
