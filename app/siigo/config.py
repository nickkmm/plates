from __future__ import annotations

import os
from collections.abc import Mapping
from typing import Final

TRANSFER_DOCUMENT_ID: Final = 74172
RECEIPT_DOCUMENT_ID: Final = 42477
RECEIPT_VOUCHER_TYPE: Final = "AdvancePayment"
INVOICE_DOCUMENT_ID: Final = 42461

INVENTORY_ACCOUNT_CODE: Final = "14300101"
INGSE_NIT: Final = "900773756"
ORIGIN_WAREHOUSE_ID: Final = 31
DESTINATION_WAREHOUSE_ID: Final = 32
IVA_TAX_ID: Final = 11056

PRODUCT_CODE_BY_PLATE_TYPE: Final[Mapping[str, str]] = {
    "MOTO PARTICULAR": "000453",
    "CARRO PARTICULAR": "000452",
    "CARRO PÚBLICO": "000461",
    "MOTO CARRO PARTICULAR": "000473",
    "MOTO CARRO PÚBLICO": "000472",
    "REMOLQUE": "000479",
    "ORNAMENTAL": "000534",
}

PAYMENT_ID_BY_METHOD: Final[Mapping[str, int]] = {
    "EFECTIVO": 13960,
    "CRÉDITO": 4736,
    "TARJETA DÉBITO": 4737,
    "TARJETA CRÉDITO": 4738,
}

PAYMENT_ID_BY_TRANSFER_ACCOUNT: Final[Mapping[str, int]] = {
    "AHORROS 7716": 13966,
    "CORRIENTE 9655": 4740,
    "BANCO BOGOTÁ": 34090,
}

SELLER_ID_BY_MAILBOX: Final[Mapping[str, int]] = {
    "placas": 759,
    "servicioalcliente": 760,
    "ovelez": 758,
    "contabilidad": 763,
}


def _is_on(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in ("1", "true")


def transfers_enabled() -> bool:
    return _is_on("SIIGO_TRANSFERS_ENABLED")


def billing_enabled() -> bool:
    return _is_on("SIIGO_BILLING_ENABLED")
