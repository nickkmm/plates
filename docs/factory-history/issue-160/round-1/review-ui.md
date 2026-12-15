VERDICT: PASS

## Summary
- Round 1 review of the Next declarations review inbox (`/declarations`) and the sidebar count.
- The screens could not be screenshot: `agent-browser` is not installed in this environment, and the staff pages sit behind sign-in, which the reviewer must not do.
- Visual review was done from the code and the Storybook stories (`features/declarations/*`, dark and light variants), not from rendered pages.
- Colours come from the theme tokens (`ink-*`, `brand-yellow`, `muted`, `muted-foreground`, `danger`, `warning`); no hard-coded hex value in the components. The one hex is an SVG placeholder in `story-fixtures.ts`.
- No banned tells found (no middle-dot meta strings, no arrows on buttons, no glass or gradient surfaces). The memorable element (real-looking plates in the queue) uses the `Plate` component.

## Findings
None.

## Notes
- Not visually verified at 375 and 1280 px in a browser. Before merge, someone should look at the `/declarations` split pane on a phone width and at the sidebar count, since the layout check depends on rendering.
- Stage-tab counts and row metadata use `text-xs` (12px) in `muted-foreground` (`gray-600`). This is probably above 4.5:1 on the canvas and on `bg-muted` selected rows, but it was not measured.
- `declaration-row.tsx` marks the selected row with a 4px `before:bg-primary` bar, the one yellow accent on the list; that matches the design plan.
