VERDICT: PASS

## Summary
- The Next.js /users/roles screen is built on the merged roles API, following the /users pattern (SidePanel, nuqs URL state, Zod form, grouped permissions).
- GET /api/roles now returns is_system, user_count and permission_count. The tests, the OpenAPI contract and the generated client are updated.
- The Flask roles screen, its templates and its web tests are removed, and the nginx roles.conf routes the new URL and 301s the old ones.
- Docs and tests were updated, and checks.sh passed on this commit.

## Findings
None.

## Notes
- app/auth/roles_api.py docstring: one line ("deleted. An unknown permission code ... Changing a role's permission set revokes the refresh tokens of") is now over-long after the edit. Rewrap it when convenient.
- Saving with no changes only shows a "Cambios guardados" toast and sends no request. This is fine, but it is a small behaviour choice to be aware of.
