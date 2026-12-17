VERDICT: CHANGES

## Summary
- Inicio renders as specified on 1280 and 375 px, in light and dark: the tiles, the production, attention, activity, chart and stock blocks sit on the project tokens, with no overflow and no axe violations.
- One banned pattern: the chart tooltip and its accessible name join count and date with a middle dot ("23 placas · 26/11"), which `.ux-profile.md` bans.
- The production board filters (`?overdue=true`, the removable chip and *Limpiar filtros*) look consistent with the existing filter row at both widths.
- Non-blocking: a heavy white stock bar in dark mode, a dark-grey chart in light mode, a negative-margin spacing hack in the KPI tiles, and a board column scroller that keyboard users can't reach.

## Findings
1. `frontend/src/features/dashboard/texts.ts:23-25` `platesDayText()` returns "23 placas · 26/11", used as the bar tooltip and accessible name of `plates-chart.tsx`. `.ux-profile.md` bans meta strings joined with middle dots. Change it to a comma or a short phrase, for example "23 placas, 26/11" or "23 placas el 26/11", and update the doc comment and the `platesDayText` expectations in `frontend/test/dashboard.test.tsx`. The build's note that the dot is "the spec's text" does not override the profile.

## Notes
- Dark mode, `blank-stock-list.tsx`: a category at full stock draws a solid white bar (`bg-foreground`), the loudest element on the card. Consider a quieter tone for the normal state, reserving the red for low stock.
- Light mode, `plates-chart.tsx`: the 13 non-highlighted bars use `fill-muted-foreground`, a heavy charcoal that competes with the yellow bar. A lighter token would keep the yellow as the one accent. This is taste.
- `kpi-tiles.tsx`: the second `<dd>` of `KpiTile` uses `-mb-3` to pull the link line up. It works but is fragile; a plain flex column with a fixed gap would do the same job.
- 375 px, `/production?overdue=true`: the board's horizontal column scroller is not keyboard focusable (axe `scrollable-region-focusable`). This is probably pre-existing; if the branch touched the scroller, make it focusable with a name, or note it as a follow-up.
- The Next dev overlay ("Cache disabled") covers the last Producción row in the 375 px capture. It is a dev-only artifact, not a product issue.
- Checked with Playwright (agent-browser is not installed here): `/` for an admin-like permission set at 1280 and 375 px in light and dark, and `/production?overdue=true` at 1280 and 375 px in light. Screenshots were not attached because they show local data shapes.
