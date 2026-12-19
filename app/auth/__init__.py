"""The auth domain: login, refresh and logout (app/auth/login.py and
the JSON API), the users and roles admin screens, the customers' portal
users (app/auth/portal_accounts.py), and their SQL
(app/auth/repository/). The per-request access check, permission_required,
lives in app/shared/auth.py.

Dependency rule: other domains may import app.auth, and app.auth imports no
other domain package. app.shared and stdlib or third-party libraries are
always fine.
"""
