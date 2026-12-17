VERDICT: CHANGES

## Summary
- The screen reuses the app's tokens (`top-bar-scheme`, `brand-yellow`, `danger`, `warning`, `muted-foreground`) and the shared `Button`, `Checkbox` and `Input` primitives; no new hex values or one-off CSS were found in the declarations feature.
- The new `RadioGroup` primitive follows the `ui/` pattern (`data-slot`, focus ring, tokens).
- Contrast of the text tokens on the ink panel and on the canvas reads as AA by the token values (about 6.5:1 for muted text on ink, 4.6:1 for the warning note).
- One likely visible problem: the stepper labels at 375 px (see Findings 1). Not confirmed on screen.
- The visual audit could not run: `agent-browser` was blocked by the auto-mode check, and the Next dev server did not start on port 5762 because another dev server already holds this worktree. No screenshots were taken at 375 or 1280 px, so light and dark were checked only from the token values.

## Findings
1. frontend/src/features/declarations/components/step-indicator.tsx: at 375 px the five step labels share about 57 px each. "Confirmación" (12 chars at `text-xs`) is wider than that and has no break opportunity, so it likely runs past its own yellow rule and into the panel padding. Fix: hide the step labels below `sm` (the numbers, the "Paso N de 5" line and the step heading already name the step), or let the label wrap inside its column. Then check the 375 px screenshot of the Vehículos step and the Confirmación placeholder step.
2. Audit not run: the ux-audit visual pass (375 and 1280 px, light and dark, the 40 stories and the longest values of 30 cards and 200 characters) is still needed. Rerun this review once `agent-browser` is available for this session, or confirm the screenshots from the builder's run.

## Notes
- The step indicator and the company header sit on `top-bar-scheme` without the yellow stripes. That matches the rule that stripes stay on brand panels, and it is consistent with the app top bar.
- `text-muted-foreground` inside `top-bar-scheme` resolves to `#A3A3A3`, so the pending steps and the header details are readable on `#1E1E1E`.
- Copy checked against the banned tells: no middle-dot meta strings, no "→" on buttons, no tracked ALL-CAPS eyebrows. The only eyebrow-like line is "Paso N de 5", which is sentence case.
- Vehicle and plate cards use `rounded-xl` with `border bg-card`, the same as the step panel. They are consistent with each other, but not with a shadow-based elevation, which is acceptable for a staff form.
- Touch targets look right by class: radio rows `min-h-12`, the consent row `min-h-11`, the buttons `size="lg"`.
