VERDICT: PASS

## Summary
- Reviewed `/orders/new` (Form pattern, two columns from xl, one column with a bottom save bar below) at 375 and 1280 px in light and dark, from the builder's screenshots (blank, filled, viewport and dialog states).
- The screen uses the theme tokens: `bg-card` summary panel, hairline section dividers, `brand-yellow` only on the primary save button and the plate chips. No hard-coded hex, gradient, glass or backdrop filter in the diff.
- Layout holds at 375 px: no sideways scroll seen, the summary stacks below the form, and the Quitar and save controls are 44 px tall.
- Only a shadow-md on the customer suggestion popover and the orange "already in order" text need a second look; both are Notes, not blockers.
- Caveat: I did not start a fresh dev server or browser session in this round; the evidence is the screenshots the builder captured.

## Findings
None.

## Notes
- The "Ya está en el pedido" warning uses an orange text on the light background (light-1280-filled.png). Check it reaches 4.5:1 against the surface; if not, use the destructive or warning token.
- The sticky bottom save bar covers the lower part of the summary panel at 375 px in the captured screenshot; it is intended, but confirm the last summary row and "Descartar borrador" can be scrolled above it.
- The dev-overlay badge ("Cache disabled") sits over the save bar in the mobile screenshots. That is the Next dev tool, not the app, but check it again in a production build.
- Matters of taste: the plate chips in the summary are the most saturated element; they read well, so no change is asked.
