VERDICT: CHANGES

## Summary
- The proxy routing, inline redirects, cookie path change, removal of refresh/continue and the redirect branch, the legacy flag cleanup and the docs match the spec, and the tests cover them well.
- Commit 7b76788 ("Drop the unused deploy/nginx/routes mounts") edits docker-compose.yml and .github/workflows/test.yml. The spec marks both as out of scope and says a person removes the mounts by hand.
- That is the only blocker. Everything else is fine.

## Findings
1. docker-compose.yml, .github/workflows/test.yml (commit 7b76788): revert this commit, or restore both files to origin/main. The spec's Out of scope section forbids editing docker-compose.yml and .github/workflows/*, including the bind mounts and their comments. Requirement 14 and AC 16 say the PR description tells a human to remove the two bind mounts by hand, and Docker creates an empty folder for a missing source, so both keep working until then. Keep the PR body note, and make sure the ARCHITECTURE.md note about the leftover mount stays accurate. build.md's claim of "Protected paths: none changed" is also wrong while this commit is there.

## Notes
- If the compose mount is removed in a later PR, tests/test_nginx_conf.py needs no change. It reads nginx.conf and the compose image tag only.
- The build.md deviation (Vitest test in frontend/test instead of next to nav.ts) is fine, because vitest only collects frontend/test.
