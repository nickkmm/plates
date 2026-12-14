"""The request and response bodies of the JSON auth API (app/auth/api.py),
of the users API (app/auth/users_api.py) and of the roles API
(app/auth/roles_api.py)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict


class LoginRequest(BaseModel):
    # strict: a number or a list is not a username or a password
    model_config = ConfigDict(strict=True)

    username: str
    password: str


class UserOut(BaseModel):
    id: int
    username: str
    roles: list[str]


class LoginResponse(BaseModel):
    user: UserOut
    permissions: list[str]


class MeUser(BaseModel):
    id: int
    username: str


class MeResponse(BaseModel):
    user: MeUser
    permissions: list[str]


class ManagedUserOut(BaseModel):
    """A user as the users API returns it: never the password hash."""

    id: int
    username: str
    # internal role names, sorted
    roles: list[str]
    active: bool
    created_at: datetime | None


class ManagedUserList(BaseModel):
    items: list[ManagedUserOut]


class UserPath(BaseModel):
    user_id: int


class UserCreate(BaseModel):
    # strict: a number is not a username; forbid: a typo is not a no-op
    model_config = ConfigDict(strict=True, extra="forbid")

    username: str
    password: str
    password_confirm: str
    roles: list[str]


class UserUpdate(BaseModel):
    """A partial update: an omitted key keeps the stored value. An explicit
    null is refused by the view (neither field can be cleared)."""

    model_config = ConfigDict(strict=True, extra="forbid")

    roles: list[str] | None = None
    active: bool | None = None


class RoleOut(BaseModel):
    """A role as the roles API returns it: its internal name and its label."""

    name: str
    label: str


class RoleList(BaseModel):
    items: list[RoleOut]


class PasswordSet(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    password: str
    password_confirm: str
