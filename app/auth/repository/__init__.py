"""SQL for the auth domain: the users, roles, refresh_tokens and login_attempts tables, one module per table.

    users.py -- users / user_roles reads/writes (the login flow in
                app/auth/login.py and the admin screen).
    roles.py -- roles / role_permissions / permissions reads/writes (the
                permission catalog itself lives in app/auth/permissions.py,
                mirrored in the `permissions` table).
    refresh_tokens.py -- refresh_tokens reads/writes (token hashes only; the
                rules live in app/auth/refresh_tokens.py).
    login_attempts.py -- login_attempts reads/writes (the limit lives in
                app/auth/login_limit.py).

See app/shared/db.py for the connection pool and the transaction contract
every function here follows (it receives an open `conn` and never commits or
rolls back itself). Every public function is re-exported below, explicitly
(not `import *`), so callers write `repository.list_roles(conn)`.
"""

from __future__ import annotations

from app.auth.repository.account_tokens import (
    AccountTokenRecord,
    count_account_tokens_created_by,
    count_account_tokens_for_user,
    expire_account_tokens,
    get_account_token_for_update,
    insert_account_token,
    mark_account_token_used,
    users_with_unused_invitation,
)
from app.auth.repository.login_attempts import (
    count_recent_login_failures,
    insert_login_attempt,
    last_successful_logins,
)
from app.auth.repository.refresh_tokens import (
    RefreshTokenRecord,
    get_refresh_token_for_update,
    insert_refresh_token,
    revoke_refresh_token,
    revoke_refresh_token_family,
    revoke_user_refresh_tokens,
)
from app.auth.repository.roles import (
    PermissionRecord,
    RoleRecord,
    create_role,
    delete_role,
    get_role,
    get_role_permissions,
    list_permissions,
    list_roles,
    update_role,
)
from app.auth.repository.users import (
    UserRecord,
    assign_role,
    count_active_users_with_role,
    create_user,
    get_user_by_id,
    get_user_by_username,
    get_user_permissions,
    list_users,
    list_users_for_customer,
    list_users_with_role,
    set_must_change_password,
    set_user_password,
    set_user_roles,
    unassign_role,
    update_user,
)

__all__ = [
    "AccountTokenRecord",
    "PermissionRecord",
    "RefreshTokenRecord",
    "RoleRecord",
    "UserRecord",
    "assign_role",
    "count_account_tokens_created_by",
    "count_account_tokens_for_user",
    "count_active_users_with_role",
    "count_recent_login_failures",
    "create_role",
    "create_user",
    "delete_role",
    "expire_account_tokens",
    "get_account_token_for_update",
    "get_refresh_token_for_update",
    "get_role",
    "get_role_permissions",
    "get_user_by_id",
    "get_user_by_username",
    "get_user_permissions",
    "insert_account_token",
    "insert_login_attempt",
    "insert_refresh_token",
    "last_successful_logins",
    "list_permissions",
    "list_roles",
    "list_users",
    "list_users_for_customer",
    "list_users_with_role",
    "mark_account_token_used",
    "revoke_refresh_token",
    "revoke_refresh_token_family",
    "revoke_user_refresh_tokens",
    "set_must_change_password",
    "set_user_password",
    "set_user_roles",
    "unassign_role",
    "update_role",
    "update_user",
    "users_with_unused_invitation",
]
