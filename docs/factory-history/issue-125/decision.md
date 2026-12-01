ESCALATE

## Summary
- Front-end-only PR: adds 7 shadcn primitives and the shared list components (DataTable, FilterBar, SidePanel, PageHeader, EmptyState, StatusBadge, ConfirmDialog, skeletons, KeyboardHint, themed Toaster and toast helpers with Undo), each with stories.
- Round 1 review-ui found one problem: the FilterBar filter Select was 32px tall next to 44px controls. Round 2 fixed it and documented the 44px rule in docs/FRONTEND.md.
- Round 2 also made the Storybook axe scan retry, at most 5 times, when the a11y addon is still running. Any other error and any violation still fail the scan.
- Final round: GATE PASS and all three reviews PASS. No schema, API, Python, dependency, CI or deploy change.
- Escalated only because a person always merges in this project. Recommendation: merge.

## Why
Every acceptance criterion is met with convincing evidence. I re-ran the criterion 3, 4 and 5 greps myself and they come out clean. The change stays inside intake's Scope and touches none of the sensitive areas: no auth, money, migrations, env, Docker or CI, and package.json and package-lock.json are unchanged. The review notes that are still open (the `bg-black/10` overlay, the dark-mode Undo button's low edge contrast, a clickable row with no role, no live region on the skeleton) are polish and guidance for future screens, not defects.

## Acceptance criteria
1. Files and stories exist: met. The diff stat lists every component with a `*.stories.tsx` next to it, plus the 7 new `ui/` primitives.
2. Components stay under about 150 lines: met. The largest non-ui file is `data-table/data-table.tsx` at 144 lines (I checked with wc).
3. No hex colors, inline styles or API imports: met. I re-ran the grep and it printed nothing.
4. No business words in components: met. I re-ran the grep and it printed nothing.
5. One themed Toaster in providers.tsx: met. The grep shows the import from `@/components/toaster` and a single mount, with no import from sonner.
6. Vitest covers sorting, row click, selection, slots, dialog and panel focus, FilterBar and Undo: met. build.md reports 38 passing tests. `toast.ts` has an `undone` guard so Undo fires only once.
7. Storybook build and axe scan pass: met. 121 passed, light and dark, and the retry only catches the "already running" error (confirmed by review-code).
8. Narrow, ManyRows and SidePanel scroll and focus behaviour: met. A one-off Playwright run measured it: container scroll 624 > 318 with no page scroll, a sort of 1 000 rows in about 0.1 s, and scrollY kept at 2138 with focus returned.
9. docs/FRONTEND.md records horizontal scroll and the composite list: met, per build.md and the docs diff (60 lines).
10. The PR description lists the improvements: met. PR #206 has an "Improvements over the issue and docs" section, each item with its reason.

## For the human
Recommendation: merge

- Nothing here touches the back end, migrations, env, Docker, CI, auth, prices or cuadre. No screen uses these components yet, so merging changes nothing users see. The only change to the running app is the themed Toaster in `frontend/src/app/providers.tsx`.
- Worth a quick look:
  - `frontend/src/components/data-table/data-table.tsx`: the API every list screen will build on.
  - `frontend/src/components/use-return-focus.ts`: a focus-return workaround for Radix.
  - `frontend/src/components/status-badge.tsx`: `color-mix` darkens the success text in light mode instead of changing the token.
  - `frontend/e2e-storybook/stories.spec.ts`: the retry in the axe scan.
- Optional follow-ups from the reviews:
  - A theme token for the `bg-black/10` overlays in `ui/sheet.tsx` and `ui/alert-dialog.tsx`.
  - A lighter dark-mode fill for the "Deshacer" toast button.
