STATUS: READY

# Build: Shared form components: MoneyInput, PlateInput, Combobox, DateRangePicker, FileDropzone

## Summary
- Adds MoneyInput, PlateInput, Combobox, DateRangePicker and FileDropzone to `frontend/src/components/`, each with stories (light and dark, axe clean) and Vitest tests.
- Adds `parseMoney`, `formatMoneyInput` and `normalizePlate` to `lib/format.ts` (`formatCurrency` shares the grouping, output unchanged) and `lib/dates.ts` (`todayInBogota` and the four preset ranges).
- Adds the shadcn `popover`, `command` and `calendar` primitives; one new dependency, `react-day-picker`.
- Documents the components in `docs/FRONTEND.md` ("Shared form components"); front end only, draft PR #207.
- Round 2: the DateRangePicker trigger now has the same bordered 44px field look as the Combobox, Input and Select (shared `fieldTriggerClass`).

## Changes
- `frontend/src/lib/format.ts`: `groupThousands` shared by `formatCurrency` and the new `formatMoneyInput`; new `parseMoney` and `normalizePlate`.
- `frontend/src/lib/dates.ts` (new): `todayInBogota(now?)`, `todayRange`, `yesterdayRange`, `thisWeekRange` (Monday to today), `thisMonthRange` (1st to today), `DateRange` type.
- `frontend/src/components/ui/popover.tsx`, `command.tsx`, `calendar.tsx` (new): shadcn radix-nova primitives, taken from `shadcn view` (the `shadcn add` CLI fails in this environment when it spawns npm) and adapted to the repo's imports; `command.tsx` trimmed to the parts used (no dialog/input-group), with 44px input and items.
- `frontend/src/components/money-input.tsx` (+ stories): `value: number | null`, `$` affix `aria-hidden`, `inputMode="numeric"`, digits only, caret kept on the same digit; rest props (ref, onBlur, name, id, disabled, aria-*) reach the input.
- `frontend/src/components/plate-input.tsx` (+ stories): `onChange` gets `normalizePlate(value)`; `validate` message under the field with `aria-describedby` / `aria-invalid`; a valid value drawn with `<Plate type={plateType ?? ""}>`.
- `frontend/src/components/combobox/` (`combobox.tsx`, `use-debounced-search.ts`, `index.ts`, stories): generic, debounced `search` (300 ms default), stale responses dropped, loading/empty texts, optional create item, cmdk + Radix Popover, trigger with `role="combobox"` and `aria-expanded`.
- `frontend/src/components/field-trigger.ts` (new, round 2): `fieldTriggerClass`, the bordered field look shared by the Combobox and DateRangePicker triggers.
- `frontend/src/components/date-range-picker.tsx` (+ stories): trigger styled with `fieldTriggerClass` (round 2), presets as props, range calendar (Spanish locale, `weekStartsOn={1}`, 44px day cells), trigger text through `formatDate`, a single day shown once.
- `frontend/src/components/file-dropzone.tsx` (+ stories): a focusable button zone (click, Enter, Space, drop), type and size checks with a `role="alert"` message from the props, drag highlight, native `<progress>` (role progressbar) with the file name.
- `frontend/test/form-format.test.ts`, `money-input.test.tsx`, `plate-input.test.tsx`, `combobox.test.tsx`, `date-range-picker.test.tsx`, `file-dropzone.test.tsx` (new).
- `frontend/package.json`, `package-lock.json`: `react-day-picker` ^9.14.0.
- `docs/FRONTEND.md`: components listed as present (no "upcoming"), `lib/dates.ts` listed, new "Shared form components" subsection.

## Acceptance criteria
1. [x] `npm run test -- --run` passes (17 files, 69 tests). `form-format.test.ts` checks `normalizePlate` on `abc 123`, `abc-123`, ` ABC123 `; `plate-input.test.tsx` checks the same three typed into PlateInput call `onChange("ABC123")`, plus the validate message.
2. [x] Same run: `parseMoney("130.000") === 130000`, `formatMoneyInput(130000) === "130.000"`, MoneyInput typing `130000` shows `130.000` and reports 130000, and value 130000 shows `130.000`.
3. [x] Same run: Combobox (fake timers) debounce, stale answer ignored, ArrowDown + Enter selects, Escape closes, create item calls `onCreate("Luis")`, "Buscando…" and "Sin resultados" appear. FileDropzone wrong type and 11 MB file each show their message and do not call `onFile`; accepted files do.
4. [x] Same run: `thisWeekRange("2026-12-06")` (Sunday) starts 2026-11-30 (Monday); `todayInBogota(new Date("2026-12-01T03:00:00Z")) === "2026-11-30"`; the calendar's first column is Monday.
5. [x] `npm run lint`, `npm run typecheck`, `npm run build`: all pass.
6. [x] `npm run build-storybook && npm run storybook:a11y`: 183 passed. `storybook-static/index.json` lists Components/MoneyInput (Empty, With Value, Disabled, Invalid, In React Hook Form), Components/PlateInput (Empty, Raw Typed, Invalid, Valid Particular, Valid Publico, Valid Remolque, Disabled), Components/Combobox (Closed, Loading, Results, Empty, With Create Item, Selected), Components/DateRangePicker (Empty, Today, Yesterday, This Week, This Month, Custom Range, Calendar Open), Components/FileDropzone (Idle, Drag Over, Wrong Type Rejected, Too Large Rejected, Uploading, Disabled). I also ran axe on the whole page (popovers included) for the open stories and screenshotted them in both themes; that found and I fixed `aria-dialog-name` and `aria-required-children` on the popovers.
7. [x] `git diff origin/main -- frontend/test/format.test.ts` is empty (the new cases are in `form-format.test.ts`); the existing cases pass.
8. [x] The grep over the five component files (excluding stories) finds nothing (exit 1).
9. [x] `docs/FRONTEND.md` has no "upcoming" note and has "### Shared form components".
10. [x] `git diff --stat origin/main` touches only `docs/FRONTEND.md` and `frontend/` (no `app/`, `frontend/src/app/`, `frontend/src/features/` or `factory/`).
11. [x] PR #207 lists the improvements with their reasons and names `react-day-picker`.

## Validation
Round 2 (after the trigger change):
- `npm run lint`, `npm run typecheck`, `npm run test -- --run` (69 passed), `npm run build`: pass.
- `npm run build-storybook && STORYBOOK_PORT=5411 npm run storybook:a11y`: 183 passed.
- `bash factory/checks.sh`: pass (exit 0).
- Screenshots of DateRangePicker (Empty, Custom Range) next to Combobox (Selected) in light and dark: same bordered, rounded-lg, 44px field.

Round 1:
- `cd frontend && npm run test -- --run`: pass (69 tests).
- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run gen:api:check`: pass.
- `npm run build-storybook && STORYBOOK_PORT=5411 npm run storybook:a11y`: 183 passed.
- `bash factory/checks.sh` from the worktree: pass (exit 0; Postgres tests skipped locally, as no database was configured in this shell).

## Log
### Round 1
- Set up the worktree (`.venv` with requirements-dev, `npm ci` in `frontend/`).
- `npx shadcn add` failed (it spawns npm from a wrong path), so the primitives were taken from `shadcn view` and adapted by hand; `react-day-picker` installed with `npm install`.
- Built the helpers, the five components, stories and tests; kept `format.test.ts` untouched to satisfy criterion 7.
- Whole-page axe and screenshots found the popovers missing a dialog name and the loading item breaking listbox children, and the FileDropzone rejected stories not dropping a file (testing-library's `fireEvent.drop` loses the files in a real browser); fixed all three.
- Opened draft PR #207.

### Round 2
- review-ui.md finding 1 (DateRangePicker trigger was a borderless ghost pill, unlike the bordered fields): replaced the ghost `Button` with a plain `PopoverTrigger` styled with the field classes, kept the `aria-label`. Following the reviewer's note, the classes moved to a shared `fieldTriggerClass` (`components/field-trigger.ts`), now used by the Combobox trigger too. The stories wrap the picker in a `w-72` box, since the trigger is full width like the other fields.
- review-code.md and review-ux.md: PASS. I made no changes for their notes. The intermediate single-day `onChange` on the first calendar click and the missing MoneyInput maximum are for the screens that use these components to handle, as the reviewers say.
- Pushed 8f005bd to the PR.
