from __future__ import annotations

import pytest

from app.shared.normalize import PLATE_TYPES
from app.siigo import config


def test_every_plate_type_has_its_own_product() -> None:
    assert set(config.PRODUCT_CODE_BY_PLATE_TYPE) == set(PLATE_TYPES)
    assert len(set(config.PRODUCT_CODE_BY_PLATE_TYPE.values())) == len(PLATE_TYPES)


def test_the_transfer_ids_match_the_plan() -> None:
    assert config.TRANSFER_DOCUMENT_ID == 74172
    assert config.INVENTORY_ACCOUNT_CODE == "14300101"
    assert config.INGSE_NIT == "900773756"
    assert (config.ORIGIN_WAREHOUSE_ID, config.DESTINATION_WAREHOUSE_ID) == (31, 32)


@pytest.mark.parametrize(
    ("variable", "enabled"),
    [
        ("SIIGO_TRANSFERS_ENABLED", config.transfers_enabled),
        ("SIIGO_BILLING_ENABLED", config.billing_enabled),
    ],
)
def test_flags_are_off_until_turned_on(variable, enabled, monkeypatch: pytest.MonkeyPatch) -> None:
    assert enabled() is False
    monkeypatch.setenv(variable, "0")
    assert enabled() is False
    monkeypatch.setenv(variable, "1")
    assert enabled() is True
