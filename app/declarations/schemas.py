"""The models of the declarations JSON APIs: the file download paths and the
staff review list, detail and update (app/declarations/api.py), and the public
form and its submission (app/declarations/public_api.py).

Plain types in the path and query models: an unknown kind, side, stage or
reason is decided in the view (404 or 400 invalid_filter), so flask-openapi3's
own validation never answers. The update bodies are declared for the contract
and validated by hand in the view.
"""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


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


class CustomerChoiceIn(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    name: str
    document_number: str
    customer_name: str | None
    parent_customer_id: int | None = None


class RepeatedDocumentPersonOut(BaseModel):
    name: str
    document_number: str


class RepeatedDocumentCompanyOut(BaseModel):
    id: int
    name: str


class RepeatedDocumentCustomerOut(BaseModel):
    id: int | None
    name: str
    company: RepeatedDocumentCompanyOut | None


class RepeatedDocumentDetail(BaseModel):
    code: str
    message: str
    person: RepeatedDocumentPersonOut
    customers: list[RepeatedDocumentCustomerOut]


class RepeatedDocumentResponse(BaseModel):
    error: RepeatedDocumentDetail


class DeclarationApprove(BaseModel):
    """Approve a pending declaration. `reassign_card_ids` are card ids (of
    this declaration) whose existing ownership card belongs to another
    customer and moves to the declared owner; a blank note is null."""

    # strict: a number is not a note; forbid: a typo like "nota" is not a no-op
    model_config = ConfigDict(strict=True, extra="forbid")

    status: Literal["approved"]
    note: str | None = None
    reassign_card_ids: list[int] = []
    customer_choices: list[CustomerChoiceIn] = []


class DeclarationReject(BaseModel):
    """Reject a pending declaration; the note is required."""

    model_config = ConfigDict(strict=True, extra="forbid")

    status: Literal["rejected"]
    note: str


class DeclarationNotarized(BaseModel):
    """Mark (true) or undo (false) that the notarized copy came back."""

    model_config = ConfigDict(strict=True, extra="forbid")

    notarized: bool


class DataPolicyOut(BaseModel):
    """The personal-data authorization (Ley 1581 de 2012). In
    `paragraph_2_parts` the second part is the contact e-mail and the fourth
    the policy URL, to draw as links."""

    title: str
    paragraph_1: str
    paragraph_2_parts: list[str]


class MarketingOut(BaseModel):
    """The commercial-information question and the two values
    `marketing_consent` takes."""

    statement: str
    choice_yes: str
    choice_no: str


class DeclarationFormOut(BaseModel):
    """What the public form needs. `form_token` goes back in the submission;
    `turnstile_site_key` is null when there is no widget to draw."""

    form_token: str
    turnstile_site_key: str | None
    document_types: list[str]
    reasons: list[str]
    vehicle_types: list[str]
    cities: list[str]
    max_plates_by_type: dict[str, int]
    max_cards: int
    data_policy: DataPolicyOut
    marketing: MarketingOut


class PublicDeclarationCreate(BaseModel):
    """The multipart body of a public declaration: the declarant, the
    signature (a PNG data URL, not a file), both cédula photos and 1 to
    `max_cards` ownership cards. The fields of each card carry the index the
    browser gave it, which may skip numbers: `card_<i>_plate_number`,
    `card_<i>_transit_license`, `card_<i>_engine_number`,
    `card_<i>_chassis_number`, `card_<i>_vehicle_type`,
    `card_<i>_registered_in`, `card_<i>_vehicle_brand`, `card_<i>_reason`,
    `card_<i>_plate_quantity`, `card_<i>_plates_lost` (any value: no used
    plates to photograph) and the photos `card_<i>_front`, `card_<i>_back` and
    `card_<i>_used_plates`. Field errors use these same names, or `cards` for
    the number of cards. Declared for the contract only: the view reads and
    checks the form by hand."""

    model_config = ConfigDict(extra="allow")

    form_token: str
    turnstile_response: str | None = Field(default=None, alias="cf-turnstile-response")
    website: str | None = Field(default=None, description="Leave it empty.")
    acting_as: str
    declarant_name: str
    declarant_document_type: str
    declarant_document_number: str
    declarant_address: str
    declarant_neighborhood: str
    declarant_municipality: str
    declarant_phone: str
    declarant_email: str | None = None
    declarant_id_front: bytes
    declarant_id_back: bytes
    signature: str
    accept_terms: str
    accept_data_policy: str
    marketing_consent: str


class DeclarationReceivedOut(BaseModel):
    """The same body for every accepted submission: it never tells the status
    of the declaration."""

    received: bool
