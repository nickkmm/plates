VERDICT: PASS

## Summary
- Builds the Next.js /login screen (brand panel, RHF + Zod form, useLogin, connected LoginScreen) as the spec asks, with full navigation through assign/replace and safeNextPath.
- Routes /login to Next with login.conf and adds static nginx tests. Flask's login view and login.html are removed, and POST /logout stays.
- Adds login_url()/LOGIN_PATH in app/shared/auth.py, used by _refuse, refresh_continue and logout_continue. No auth_routes.login reference is left.
- Python tests now sign in through /api/auth/login and add 404 checks for Flask /login. Vitest, stories, e2e and docs are included. The gate passed.

## Findings
None.

## Notes
- CLAUDE.md still says login.py is "shared by the Jinja `/login` and `/api/auth`". That is now stale, since the Jinja login is gone. Update it to say it serves `/api/auth` and the Jinja `/logout`.
- The full-stack e2e run was not done, as the build notes say. The skip-without-env design matches the spec.
