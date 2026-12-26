"""The request and response bodies of the JSON auth API (app/auth/api.py),
of the users API (app/auth/users_api.py) and of the roles and permissions API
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
    # true until PUT /api/auth/me/password succeeds
    must_change_password: bool


class MeUser(BaseModel):
    id: int
    username: str


class MeCustomer(BaseModel):
    """The customer a portal user belongs to."""

    id: int
    name: str


class MeResponse(BaseModel):
    user: MeUser
    permissions: list[str]
    must_change_password: bool
    # null for staff
    customer: MeCustomer | None


class PasswordChange(BaseModel):
    # strict: a number is not a password; forbid: a typo is not a no-op
    model_config = ConfigDict(strict=True, extra="forbid")

    current_password: str
    new_password: str


class PasswordResetRequest(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    email: str


class LinkPasswordSet(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    token: str
    new_password: str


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
    """A role as the roles list returns it: its internal name, its label,
    whether it is a system role, how many users (active or not) hold it and
    how many permissions it has (every catalog code for admin)."""

    name: str
    label: str
    is_system: bool
    user_count: int
    permission_count: int


class RoleList(BaseModel):
    items: list[RoleOut]


class RoleDetail(BaseModel):
    """One role with what the roles admin needs: whether it is a system role,
    how many users (active or not) hold it, and its permission codes."""

    name: str
    label: str
    is_system: bool
    user_count: int
    # sorted alphabetically; every catalog code for admin
    permissions: list[str]


class RolePath(BaseModel):
    name: str


class RoleCreate(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    label: str
    permissions: list[str]


class RoleUpdate(BaseModel):
    """A partial update: an omitted key keeps the stored value. An explicit
    null is refused by the view."""

    model_config = ConfigDict(strict=True, extra="forbid")

    label: str | None = None
    permissions: list[str] | None = None


class PermissionOut(BaseModel):
    """A catalog permission: its code and its Spanish label."""

    code: str
    label: str


class PermissionList(BaseModel):
    items: list[PermissionOut]


class PasswordSet(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    password: str
    password_confirm: str
