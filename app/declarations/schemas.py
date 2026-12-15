"""The models of the declarations JSON API (app/declarations/api.py): the
file download paths and the staff review list, detail and update.

Plain types in the path and query models: an unknown kind, side, stage or
reason is decided in the view (404 or 400 invalid_filter), so flask-openapi3's
own validation never answers. The update bodies are declared for the contract
and validated by hand in the view.
"""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class DeclarationPath(BaseModel):
    declaration_id: int


class DeclarationFilePath(BaseModel):
    declaration_id: int
    kind: str


class DeclarationCardPhotoPath(BaseModel):
    declaration_id: int
    card_id: int
    side: str


class DeclarationQuery(BaseModel):
    stage: str | None = None
    reason: str | None = None
    q: str | None = None


class DeclarantSummaryOut(BaseModel):
    name: str
    document_type: str
    document_number: str


class ReasonCountOut(BaseModel):
    reason: str
    count: int


class CardSummaryOut(BaseModel):
    """`plates` every plate number in card order; `plate_types` each card's
    vehicle type ("" when none) in the same order; `reasons` the cards per
    reason, PÉRDIDA first; `flagged_numbers` the 1-based numbers of the cards
    with review flags."""

    card_count: int
    plate_total: int
    plates: list[str]
    plate_types: list[str]
    reasons: list[ReasonCountOut]
    has_loss: bool
    flagged_numbers: list[int]


class AttendedOrderOut(BaseModel):
    """The production order that attended the declaration."""

    id: int
    order_number: str
    production_status: str


class DeclarationSummaryOut(BaseModel):
    id: int
    stage: str
    status: str
    acting_as: str
    created_at: datetime
    declarant: DeclarantSummaryOut
    review_flags: list[str]
    cards: CardSummaryOut
    attended_order: AttendedOrderOut | None


class StageCountsOut(BaseModel):
    """Declarations per stage, whatever the reason filter or search."""

    to_review: int
    awaiting_notarization: int
    ready: int
    attended: int
    rejected: int
    all: int


class DeclarationList(BaseModel):
    items: list[DeclarationSummaryOut]
    counts: StageCountsOut


class PersonOut(BaseModel):
    name: str
    document_type: str
    document_number: str
    address: str
    neighborhood: str
    municipality: str
    phone: str
    email: str


class FlagDetailOut(BaseModel):
    flag: str
    title: str
    lines: list[str]


class CustomerRefOut(BaseModel):
    id: int
    name: str


class OwnershipCardRefOut(BaseModel):
    id: int
    plate_number: str
    transit_license: str


class CardPhotosOut(BaseModel):
    """The URL of each stored card photo, null when none is stored."""

    front: str | None
    back: str | None
    used_plates: str | None


class DeclarationCardOut(BaseModel):
    """One ownership card as declared. `flag_details` explains each flag
    while the declaration is pending ([] after the review); `plates_lost` is
    the client's "Perdí mis placas" without a used-plates photo; `customer`
    and `ownership_card` are set once approved."""

    id: int
    number: int
    reason: str
    plate_quantity: int
    plate_number: str
    transit_license: str
    engine_number: str | None
    chassis_number: str | None
    vehicle_type: str | None
    registered_in: str | None
    vehicle_brand: str | None
    owner_relation: str | None
    owner: PersonOut
    review_flags: list[str]
    flag_details: list[FlagDetailOut]
    plates_lost: bool
    can_reassign: bool
    customer: CustomerRefOut | None
    ownership_card: OwnershipCardRefOut | None
    photos: CardPhotosOut


class DeclarationFilesOut(BaseModel):
    """The URL of each stored file of the declaration, null when none is stored."""

    signature: str | None
    notarized_pdf: str | None
    id_front: str | None
    id_back: str | None


class NotarizationOut(BaseModel):
    """`needed`: approved with a PÉRDIDA card; `received_by` a username."""

    needed: bool
    received: bool
    received_at: datetime | None
    received_by: str | None


class DeclarationOut(BaseModel):
    """One declaration as the staff review screen shows it. `reviewed_by` is
    a username; `pdf_url` is set only once approved; `photos_zip_url` only
    when a cédula or card photo is stored."""

    id: int
    status: str
    stage: str
    acting_as: str
    created_at: datetime
    review_flags: list[str]
    accepted_data_policy_at: datetime | None
    accepts_marketing: bool | None
    declarant: PersonOut
    gestor: CustomerRefOut | None
    review_note: str | None
    reviewed_at: datetime | None
    reviewed_by: str | None
    cards: list[DeclarationCardOut]
    files: DeclarationFilesOut
    pdf_url: str | None
    photos_zip_url: str | None
    plate_total: int
    notarization: NotarizationOut
    attended_order: AttendedOrderOut | None


class DeclarationApprove(BaseModel):
    """Approve a pending declaration. `reassign_card_ids` are card ids (of
    this declaration) whose existing ownership card belongs to another
    customer and moves to the declared owner; a blank note is null."""

    # strict: a number is not a note; forbid: a typo like "nota" is not a no-op
    model_config = ConfigDict(strict=True, extra="forbid")

    status: Literal["approved"]
    note: str | None = None
    reassign_card_ids: list[int] = []


class DeclarationReject(BaseModel):
    """Reject a pending declaration; the note is required."""

    model_config = ConfigDict(strict=True, extra="forbid")

    status: Literal["rejected"]
    note: str


class DeclarationNotarized(BaseModel):
    """Mark (true) or undo (false) that the notarized copy came back."""

    model_config = ConfigDict(strict=True, extra="forbid")

    notarized: bool
