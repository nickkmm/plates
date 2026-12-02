ESCALATE

## Summary
- Adds five shared form components (MoneyInput, PlateInput, Combobox, DateRangePicker, FileDropzone) to `frontend/src/components/`. Each has stories and Vitest tests. Front end only.
- Adds money, plate and Bogota date helpers to `lib/format.ts` and a new `lib/dates.ts`. The output of `formatCurrency` is unchanged.
- Adds one new runtime dependency: `react-day-picker` ^9.14.0, which also brings in `date-fns`. The intake and spec allowed it. Adding a dependency always needs a person's check.
- Round 2 gate passed, and the code, UI and UX reviews all passed. The round 1 UI finding (the date picker trigger looked different from the other fields) is fixed.
- Escalated because a person always merges here. Recommendation: merge.

## Why
Every acceptance criterion is met. The round 2 gate says `GATE: PASS` and all three reviews say `VERDICT: PASS`, with notes about follow-ups only. The change stays inside intake's Scope: `docs/FRONTEND.md` and `frontend/` only. It touches no migration, env var, deploy config, auth, declaration form, prices or cuadre. The only escalation trigger is the new dependency, `react-day-picker`, which intake and the spec named as acceptable.

## Acceptance criteria
1. Plate normalization (`abc 123`, `abc-123`, ` ABC123 ` become `ABC123`, through the helper and through PlateInput): met. Spot-checked: I ran `form-format`, `plate-input`, `money-input` and `date-range-picker` tests in the worktree, and all 20 passed. `normalizePlate` in `lib/format.ts` removes `[\s-]+` and uppercases.
2. `parseMoney("130.000") === 130000`, `formatMoneyInput(130000) === "130.000"`, MoneyInput shows "130.000": met, covered by the same run.
3. Combobox keyboard, create item, and FileDropzone rejection of a wrong type and an oversized file: met, per build.md (69 tests pass). I did not re-run these myself.
4. Monday week start and the Bogota day boundary: met. I ran the tests, and the code in `lib/dates.ts` does calendar arithmetic in UTC on the Bogota date.
5. lint, typecheck and build: met, per build.md, in rounds 1 and 2.
6. Storybook build and axe scan: met, per build.md (183 passed). All the required story titles and states are listed.
7. Existing format behaviour unchanged: met. `git diff origin/main...HEAD -- frontend/test/format.test.ts` is empty. In `format.ts`, the only change to `formatCurrency` is that it now calls the shared `groupThousands` grouping.
8. No domain words in the components: met. I re-ran the grep, and it found no matches (exit 1).
9. `docs/FRONTEND.md` updated: met. The diff stat shows the doc changed, and build.md reports the new "Shared form components" section and no "upcoming" note left.
10. Nothing changed under `app/`, `frontend/src/app/`, `frontend/src/features/` or `factory/`: met. Checked with the diff stat.
11. The PR description lists the improvements with their reasons and names `react-day-picker`: met. Checked the body of PR #207.

## For the human
Recommendation: merge

- The new dependency needs your approval: `react-day-picker` ^9.14.0, which pulls in `date-fns`. Check `frontend/package.json` and `frontend/package-lock.json`. It is front end only and does not affect the Flask deploy, migrations or data.
- No screen uses these components yet, so production behaviour does not change. The reviewers did not render the stories in a browser. Before merging, take a quick look in Storybook at the DateRangePicker and FileDropzone error text in dark mode and at phone width.
- Follow-ups for the screens that will use these components, not blockers:
  - MoneyInput has no maximum. A screen's Zod schema should set one, because values over 15 digits lose precision.
  - DateRangePicker calls `onChange` once after the first calendar click (a single day), then again after the second.
- Files to look at:
  - `frontend/src/components/date-range-picker.tsx`
  - `frontend/src/components/combobox/combobox.tsx`
  - `frontend/src/components/file-dropzone.tsx`
  - `frontend/src/lib/format.ts`
  - `frontend/src/lib/dates.ts`
  - `docs/FRONTEND.md`
