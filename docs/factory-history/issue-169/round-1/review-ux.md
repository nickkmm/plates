VERDICT: PASS

## Summary
- The change is routing, cookie and cleanup work. The only visible UI change is that every shell nav entry and palette command now uses the Next router, with no full page loads.
- I reviewed the shell diff (nav, nav-link, app-link, command palette). Every entry was already a Next screen, so behaviour doesn't change. Labels, aria-current and the icon-rail accessible names are intact.
- The 19 old-URL 301s are kept inline in nginx, so bookmarks keep working. The tests pin the redirect list.
- An expired or missing token now gives a JSON 401 on non-API views, since the redirect branch is gone. No Flask HTML page is left to redirect from, and the Next login flow handles the 401.
- I didn't run the dev server or a browser: nothing new on screen to look at.

## Findings
None.

## Notes
- The leftover `routes` bind mounts in docker-compose.yml and test.yml are flagged in build.md. This is a deploy matter, not UX.
- Someone should click through the sidebar and the palette once after deploy.
