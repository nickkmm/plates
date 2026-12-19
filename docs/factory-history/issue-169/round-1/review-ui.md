VERDICT: PASS

## Summary
- Job 078 (issue #169) routes every page to Next and narrows the access cookie to `/api`. It is a routing, cookie and proxy change.
- The only frontend change near the UI is the shell: the sidebar entries and the command palette now always use `next/link` / the Next router, instead of a plain `<a>` for "legacy" entries.
- The `className` values, markup classes and tokens in the shell are unchanged in the diff, so the rendered styling should match the current app.
- No new screen or component was added, and no colour, type, spacing or radius value moved.
- I did not start the dev server or take screenshots: the diff shows no styling change, so there was nothing visual to compare.

## Findings
None.

## Notes
- `frontend/src/features/shell/components/nav-link.tsx` now renders one `<Link>` for every entry, where legacy entries used a plain `<a>`. The same `className` and `aria-current` are passed, so the look is the same. The one difference is client-side navigation, which is behaviour, not styling.
- `app-link.tsx` still uses a plain `<a>` for an href that is data (an `/api` download) through `isFullPageHref`, so those links keep their old look.
- The `legacy` flag and `server.ts` are deleted. Neither affected how anything is drawn.
- Worth a glance by a person on the phone-width sidebar after merge, since the nav element changed on every page. This is a check, not a finding.
