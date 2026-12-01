VERDICT: PASS

## Summary
- Adds the INGSE tokens, a dark theme (next-themes), format helpers, Button/Input/Label/Textarea/Select, plateStyle/Plate and ThemeToggle, as the spec asks.
- Storybook gets a theme switcher, the build script, stories for every component and a separate axe scan in both themes; it stays out of the default e2e run.
- Tokens are mapped in @theme inline, the shadcn variables point at them, and .dark does not touch brand-yellow or any plate token. No hex literal outside globals.css (checked with rg).
- format.ts is independent of machine TZ and locale (Intl with America/Bogota, a manual thousands separator); a date-only string is read at -05:00.
- Tests, docs (FRONTEND.md, README) and the byte-copied logo are in place. The gate passed.

## Findings
None.

## Notes
- The shadcn components import `cn` from the "cn" package, while `plate.tsx` uses `@/lib/utils`. Both resolve to the same function, but one import style would read better. The CLI generated this, so it is not blocking.
- Button hover uses an inline `color-mix(...)` arbitrary value. It works, but a token would be tidier later.
- The unknown plate style uses `border-muted-foreground` on `bg-muted`. It is readable, and the axe scan covers it.
