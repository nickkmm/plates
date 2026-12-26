"""The request and response bodies of the JSON customers API (app/customers/api.py)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict


class CustomerRefOut(BaseModel):
    id: int
    name: str


class CustomerBillingOut(BaseModel):
    name: str
    document_type: str | None
    document_number: str | None


class CustomerSummary(BaseModel):
    id: int
    name: str
    type: str | None
    document_type: str | None
    document_number: str | None
    phone: str | None
    email: str | None
    municipality: str | None
    parent: CustomerRefOut | None


class CustomerList(BaseModel):
    items: list[CustomerSummary]


class MunicipalityList(BaseModel):
    items: list[str]


class CustomerOut(BaseModel):
    id: int
    name: str
    type: str | None
    document_type: str | None
    document_number: str | None
    document_relation: str | None
    phone: str | None
    email: str | None
    address: str | None
    neighborhood: str | None
    municipality: str | None
    parent: CustomerRefOut | None
    members: list[CustomerRefOut]
    billing: CustomerBillingOut


class CustomerUpdate(BaseModel):
    """A partial update: an omitted key keeps the stored value, null or a
    blank string clears it."""

    # strict: a number is not a phone; forbid: a typo like "nombre" is not a no-op
    model_config = ConfigDict(strict=True, extra="forbid")

    name: str | None = None
    type: str | None = None
    document_type: str | None = None
    document_number: str | None = None
    document_relation: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    neighborhood: str | None = None
    municipality: str | None = None
    parent_customer_id: int | None = None


class CustomerMerge(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    merged_customer_id: int


class OwnershipCardOut(BaseModel):
    id: int
    transit_license: str
    plate_number: str
    engine_number: str | None
    chassis_number: str | None
    vehicle_type: str | None
    registered_in: str | None
    vehicle_brand: str | None


class OwnershipCardList(BaseModel):
    items: list[OwnershipCardOut]


class CustomerQuery(BaseModel):
    q: str | None = None
    type: str | None = None


class CustomerPath(BaseModel):
    customer_id: int


class PortalUserOut(BaseModel):
    """A customer's portal user (app/customers/portal_users_api.py); never the
    password hash. last_login_at is the latest successful login, naive UTC."""

    id: int
    username: str
    active: bool
    created_at: datetime | None
    must_change_password: bool
    last_login_at: datetime | None
    invitation_pending: bool


class PortalUserList(BaseModel):
    items: list[PortalUserOut]


class PortalUserCreate(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    email: str
    temporary_password: str


class PortalInvitationCreate(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    email: str


class PortalInvitationOut(BaseModel):
    user: PortalUserOut
    link: str
    email_sent: bool


class PortalUserUpdate(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    active: bool


class PortalUserPath(BaseModel):
    customer_id: int
    user_id: int
