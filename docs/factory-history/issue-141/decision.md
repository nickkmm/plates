ESCALATE

## Summary
- Adds one shared, presentational `<SignaturePad>` in `frontend/src/components/` (canvas with pointer events, DPR scaling, resize that keeps the drawing, PNG export as dark ink on white), with stories, 7 Vitest tests and a `docs/FRONTEND.md` entry.
- Round 1 code review found one real gap: a stroke already in progress kept drawing after the pad turned `disabled`. Round 2 fixed it and added a test for it. All round 2 reviews PASS and the gate PASS.
- The change stays in scope: 5 files, no API, schema, migration, environment, deploy or dependency change, and no screen uses the component yet.
- I escalate only because a person always merges in this project. My recommendation is to merge.

## Why
Every spec acceptance criterion is met. I re-ran four of them myself: the hex and `style=` grep, the Spanish-copy grep, the `package.json` diff and the Vitest file (7 of 7 passed). The final round has `GATE: PASS` and three `VERDICT: PASS` reviews, and their notes are non-blocking or concern the later delivery panel. None of the project's escalation triggers applies: no auth, prices, cuadre, public declaration form, migration, environment variable or deploy config is touched.

## Acceptance criteria
1. Component exists, no hex or `style=` except the two export constants: met. I re-ran the grep and the only hits are lines 10 and 11 (`EXPORT_BACKGROUND`, `EXPORT_INK`).
2. No Spanish copy in the component: met. I re-ran the grep and it returns nothing.
3. Vitest covers empty, stroke, clear, PNG export on white, and disabled: met. I re-ran `npx vitest run test/signature-pad.test.tsx` and 7 of 7 passed. The tests also cover the round 2 mid-stroke disable case and pin the `#141414` ink.
4. Canvas and button are queried by role and name: met, according to build.md and review-code.
5. Five stories pass axe in light and dark: met, according to build.md (`storybook:a11y` 541 passed, including the 10 SignaturePad runs). I did not re-run this, and the gate's `checks.sh` does not run front-end checks.
6. Manual Storybook checks (mouse, touch at 375px, resize, Tab and clear, theme switch): met, according to the builder's agent-browser and Playwright session. The round 2 UI reviewer could not screenshot because agent-browser was missing.
7. The canvas has `touch-none text-foreground` and its width is CSS width times DPR: met, according to build.md (765 = 510 x 1.5).
8. `docs/FRONTEND.md` has the tree entry and the bullet: met. I checked the diff.
9. `frontend/package.json` is unchanged: met. I checked: the diff of package.json and the lockfile is empty.

## For the human
Recommendation: merge

- This is a self-contained front-end component that no route uses yet, so merging it changes nothing users see in production. It adds no dependency, migration, environment variable or deploy change.
- Before merging, check that CI on PR #245 is green for the front end (`npm run lint`, `typecheck`, `test -- --run`, `build`). The factory gate's `checks.sh` skipped those because only `frontend/` and `docs/` changed. The builder reports them passing, and I re-ran only the SignaturePad Vitest file.
- Optional: open Storybook, Components/SignaturePad, and draw once on a real tablet. The touch check was done only with emulation.
- Points for the next task (the delivery panel), not for this PR: give staff who can't draw a fallback, screenshot the pad in the page at 375 and 1280 px in both themes, and watch `repaint()` on every pointer move on low-end tablets.
- Files to look at: `frontend/src/components/signature-pad.tsx`, `frontend/src/components/signature-strokes.ts`, `frontend/test/signature-pad.test.tsx`, `frontend/src/components/signature-pad.stories.tsx`, `docs/FRONTEND.md`.
