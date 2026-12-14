"""Tests for the declaration download access rule (service.may_download), pure."""

from __future__ import annotations

import pytest

from app.declarations.service import (
    DOWNLOAD_CARD_PHOTO,
    DOWNLOAD_PDF,
    DOWNLOAD_PHOTOS_ZIP,
    FILE_KINDS,
    may_download,
)

DOWNLOADS = (*FILE_KINDS, DOWNLOAD_CARD_PHOTO, DOWNLOAD_PDF, DOWNLOAD_PHOTOS_ZIP)
PRODUCTION_DOWNLOADS = {"id_front", "id_back", DOWNLOAD_CARD_PHOTO}


@pytest.mark.parametrize("download", DOWNLOADS)
@pytest.mark.parametrize("linked", [True, False])
@pytest.mark.parametrize("can_view_production", [True, False])
def test_declarations_review_opens_every_declaration_download(download, linked, can_view_production):
    assert may_download(
        can_review=True, can_view_production=can_view_production, linked=linked, download=download,
    )


@pytest.mark.parametrize("download", DOWNLOADS)
def test_production_view_opens_only_the_photos_of_a_linked_declaration(download):
    assert may_download(
        can_review=False, can_view_production=True, linked=True, download=download,
    ) == (download in PRODUCTION_DOWNLOADS)


@pytest.mark.parametrize("download", DOWNLOADS)
def test_production_view_opens_nothing_of_an_unlinked_declaration(download):
    assert not may_download(can_review=False, can_view_production=True, linked=False, download=download)


@pytest.mark.parametrize("download", DOWNLOADS)
@pytest.mark.parametrize("linked", [True, False])
def test_neither_permission_opens_no_declaration_download(download, linked):
    assert not may_download(can_review=False, can_view_production=False, linked=linked, download=download)


def test_an_unknown_declaration_download_is_refused_to_production():
    assert not may_download(can_review=False, can_view_production=True, linked=True, download="foo")
