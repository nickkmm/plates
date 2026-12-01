# Shared form components: MoneyInput, PlateInput, Combobox, DateRangePicker, FileDropzone

> Issue #126: Add the shared form components: MoneyInput, PlateInput, Combobox, DateRangePicker and FileDropzone

## Summary
- Adds five presentational form components to `frontend/src/components/`, each with Storybook stories (light and dark, axe clean) and Vitest tests.
- The money and plate parse/format helpers go in `frontend/src/lib/format.ts`, next to `formatCurrency` and `formatPlate`.
- PlateInput removes spaces and dashes. That goes one step further than `clean_plate`, which removes only whitespace. The back end is not touched.
- Front end only: no screen, no route, no API call, no back-end or schema change.
- `docs/FRONTEND.md` lists the components as present instead of "upcoming" and documents them.

## Context
- Front end: `frontend/` (Next.js App Router, TypeScript strict). Layers `app -> features -> components -> components/ui`, enforced by `eslint-plugin-boundaries` (`frontend/eslint.config.mjs`, `frontend/test/boundaries.test.ts`). Rules in `docs/FRONTEND.md` ("Folder structure", "Rules", "Shared list components", "UX principles", "Point of sale", "Writing the interface (UX copy)").
- The shared components from #125 are the pattern to copy:
  - One component per file in `frontend/src/components/` (`filter-bar.tsx`, `side-panel.tsx`, `confirm-dialog.tsx`). A component that needs several files gets a folder with an `index.ts`, like `data-table/`.
  - Each has a sibling `*.stories.tsx` with `title: "Components/<Name>"`.
  - Tests are in `frontend/test/*.test.tsx`: Vitest + Testing Library on jsdom, configured in `frontend/vitest.config.mts`, setup in `frontend/test/setup.ts`.
  - Every string is a prop with a neutral Spanish default. No domain words or types.
  - `data-table/use-controllable-state.ts` already handles a value that can be controlled or uncontrolled.
- Primitives in `frontend/src/components/ui/`: `input.tsx`, `label.tsx`, `button.tsx`, `select.tsx`, `tooltip.tsx`, `sheet.tsx`, ... There is no `popover`, `command` or `calendar` primitive yet. `cmdk`, `radix-ui`, `lucide-react` and `react-hook-form` are already dependencies (`frontend/package.json`). The shadcn config is `frontend/components.json` (style `radix-nova`).
- Formatting: `frontend/src/lib/format.ts` has:
  - `formatCurrency`: COP, `.` as the thousands separator, no decimals, a `$` and a non-breaking space as prefix.
  - `formatDate`: `dd/mm/yyyy` in America/Bogota. A date-only string is read as midnight in Bogota.
  - `formatPlate`.
  - Tests are in `frontend/test/format.test.ts`.
- Plates: `<Plate number type>` in `frontend/src/components/plate.tsx` takes its color from `plateStyle(type)` in `plate-style.ts`. An empty type gets the neutral `unknown` style.
- Back end, for reference only: `clean_plate` in `app/shared/normalize.py` trims, uppercases and removes whitespace.
- Storybook:
  - `frontend/.storybook/preview.ts` switches themes with the `dark` class and sets `a11y.test = "error"`.
  - `frontend/e2e-storybook/stories.spec.ts` runs axe on every story in light and dark (`npm run build-storybook && npm run storybook:a11y`, see `frontend/README.md`, "Storybook").
- `factory/checks.sh` runs only the Python checks, so the front-end commands are listed in the acceptance criteria.

## Requirements
1. **Helpers in `frontend/src/lib/format.ts`.** Each is exported and pure, with a one-line comment like the existing ones.
   - `parseMoney(text: string): number | null` keeps only the digits and returns the integer number of pesos, or `null` when there are no digits: `"130.000"` -> `130000`, `"$ 1.500"` -> `1500`, `""` -> `null`.
   - `formatMoneyInput(value: number | null): string` returns the digits with `.` thousands separators and no currency sign: `130000` -> `"130.000"`, `null` -> `""`. It uses the same grouping as `formatCurrency` (share the grouping code). The output of `formatCurrency` must not change.
   - `normalizePlate(text: string): string` uppercases and removes all whitespace and dashes: `"abc 123"`, `"abc-123"` and `" ABC123 "` all give `"ABC123"`. `formatPlate` stays as it is.
2. **MoneyInput** (`frontend/src/components/money-input.tsx`), built on `ui/input`:
   - Props: `value: number | null`, `onChange(value: number | null)`, `onBlur`, `ref` forwarded to the `<input>` (the React 19 `ref` prop), `name`, `id`, `disabled`, and `aria-invalid` / `aria-describedby` passed through. This makes it work with React Hook Form's `Controller` or a spread `field`.
   - Shows `formatMoneyInput(value)` while typing, uses `inputMode="numeric"` and has a visible `$` affix marked `aria-hidden`.
   - Accepts only non-negative integers and ignores non-digit keystrokes.
   - After reformatting, the caret stays at the same digit position; it does not jump to the end.
3. **PlateInput** (`frontend/src/components/plate-input.tsx`):
   - Props: `value: string`, `onChange(value: string)`, `onBlur`, `ref`, `name`, `id`, `disabled`, plus the optional `validate?: (value: string) => string | null` and `plateType?: string`. `onChange` always receives the normalized value (`normalizePlate`).
   - `validate` returns an error message or `null`. When it returns a message for a non-empty value, the message shows under the field and is linked with `aria-describedby`, and the input gets `aria-invalid`.
   - When the value is non-empty and valid (no `validate`, or it returns `null`), the value is also shown as `<Plate number={value} type={plateType ?? ""} />` next to or under the input.
   - No plate patterns, plate types or business copy live in `components/`. The stories pass an example validator and type.
4. **Combobox** (`frontend/src/components/combobox/`, a folder with `index.ts` like `data-table/`, or a single file if it stays under about 150 lines):
   - Generic over the option type. Props:
     - `search: (query: string) => Promise<Option[]>`
     - `getOptionLabel` and `getOptionValue`, or a fixed `{ value, label }` option shape
     - `value` / `onChange` for the selected option
     - `label` (the accessible name) and `placeholder`
     - `debounceMs`, default 300
     - optional `createLabel?: (query: string) => string` and `onCreate?: (query: string) => void`, which together add a "create" item
     - `loadingText` and `emptyText`, with the neutral Spanish defaults "Buscando…" and "Sin resultados"
   - Debounces the search and ignores responses to stale queries. Shows the loading and empty states.
   - Keyboard: `ArrowDown` / `ArrowUp` move through the items. `Enter` selects the active item, or calls `onCreate` on the create item. `Escape` closes.
   - Built with `cmdk` and a Radix Popover. Add the shadcn `popover` and `command` primitives under `components/ui/` if needed.
   - Accessible combobox semantics: `role="combobox"`, `aria-expanded` and listbox options.
5. **DateRangePicker** (`frontend/src/components/date-range-picker/` or a single file):
   - The value is `{ from: string; to: string } | null`, with date-only `YYYY-MM-DD` strings, plus `onChange`.
   - The screen passes the presets as `presets: { label: string; range: (today: string) => { from: string; to: string } }[]`. A custom range can also be chosen in a calendar.
   - The trigger shows the range as `dd/mm/yyyy - dd/mm/yyyy` through `formatDate`. A single day shows once.
   - The calendar's weeks start on Monday.
   - Export pure date helpers, for example in `frontend/src/lib/dates.ts` or next to the component, for the stories and screens to use: `todayInBogota(now?: Date): string` and the four preset ranges (today, yesterday, this week from Monday to today, this month from the 1st to today). They are all computed in America/Bogota, whatever the machine's time zone.
   - The stories pass the preset labels (*Hoy*, *Ayer*, *Esta semana*, *Este mes*). The component does not hard-code them.
   - `react-day-picker`, added through the shadcn `calendar` primitive, is allowed. Name it in the PR description.
6. **FileDropzone** (`frontend/src/components/file-dropzone.tsx`):
   - A file can be dropped on the zone or chosen by click. The zone is a real focusable control that also opens the file chooser with `Enter` or `Space`.
   - Props:
     - `accept: string[]` (MIME types, extensions or both)
     - `maxSizeBytes: number`
     - `onFile(file: File)`, or `onFiles` if `multiple` is set
     - `progress?: number | null`, from 0 to 100, set by the screen. While set, it shows a progress bar with `role="progressbar"` and the file name.
     - `disabled`
     - copy props with neutral Spanish defaults
   - A rejected file is not passed to `onFile`. A message under the zone, announced through `role="alert"` or `aria-live`, says what happened and what to do, for example "Este tipo de archivo no se admite. Sube un archivo PDF o Excel." or "El archivo pesa más de 10 MB. Sube uno más liviano." The accepted types and the size limit in the message come from the props.
   - The zone is highlighted while a file is dragged over it.
   - It uploads nothing.
7. **Stories.** One `*.stories.tsx` per component, titled `Components/<Name>`, with these states:
   - MoneyInput: empty, with a value, disabled, invalid with an error, and inside a React Hook Form form.
   - PlateInput: empty, a raw typed value, invalid with a message, valid with `<Plate>` for a PARTICULAR, a PÚBLICO and a REMOLQUE type, and disabled.
   - Combobox: closed, loading, results, empty, with the create item, and with a selected option.
   - DateRangePicker: empty, each preset selected, a custom range, and the calendar open.
   - FileDropzone: idle, drag-over, wrong type rejected, too large rejected, uploading with progress, and disabled.
   - Every visible control has a label or accessible name, and every story passes the axe scan in light and dark.
8. **Tests** in `frontend/test/`:
   - `format.test.ts`, or a new file, tests `normalizePlate` on the three inputs, `parseMoney("130.000") === 130000` and `formatMoneyInput(130000) === "130.000"`.
   - PlateInput: typing `abc 123` calls `onChange` with `ABC123`, and a `validate` message shows under the field.
   - MoneyInput: typing `130000` shows `130.000` and reports `130000`.
   - Combobox, with fake timers: the search is debounced, `ArrowDown` + `Enter` selects, `Escape` closes, the create item calls `onCreate` with the query, and the empty and loading texts appear.
   - FileDropzone: a wrong type and an oversized file each show their message and do not call `onFile`; an accepted file calls it.
   - Date helpers: the week starts on Monday (for a Sunday, the week starts on the Monday six days before), and at 2026-12-01T03:00:00Z "today" in Bogota is 2026-11-30.
9. **Rules**:
   - Only design tokens: no inline styles, no one-off colors.
   - Main touch targets are at least 44px tall (`h-11`, like FilterBar).
   - The UX copy follows docs/FRONTEND.md: "tú", no voseo, no exclamation marks, no em dashes, sentence case.
   - No file over about 150 lines.
   - `components/` imports nothing from `features/` or `app/`.
10. **Docs**:
    - In `docs/FRONTEND.md`, "Folder structure", list MoneyInput, PlateInput, Combobox, DateRangePicker and FileDropzone as present and remove the "upcoming" note.
    - Add a short "Shared form components" subsection after "Shared list components" that gives each component's API contract: the value types, the `validate` prop, presets as props, dates in Bogota, progress from props, and `normalizePlate` removing dashes as well as what `clean_plate` removes.
    - Update `frontend/README.md` only if a new dependency changes the setup.

## Acceptance criteria
1. `cd frontend && npm run test -- --run` passes. It includes tests that `abc 123`, `abc-123` and ` ABC123 ` all become `ABC123`, through the helper and through PlateInput.
2. The same run includes tests that `parseMoney("130.000") === 130000`, that `formatMoneyInput(130000) === "130.000"`, and that MoneyInput shows "130.000" for the value 130000.
3. The same run includes a Combobox keyboard test (an arrow key + `Enter` selects, `Escape` closes, the create item calls `onCreate`). It also includes FileDropzone tests for a wrong type and for an oversized file, each showing its message and not calling `onFile`.
4. The same run includes date tests for the Monday week start and the Bogota day boundary (2026-12-01T03:00:00Z is 2026-11-30 in Bogota).
5. `cd frontend && npm run lint && npm run typecheck && npm run build` pass.
6. `cd frontend && npm run build-storybook && npm run storybook:a11y` passes. `storybook-static/index.json` contains stories titled `Components/MoneyInput`, `Components/PlateInput`, `Components/Combobox`, `Components/DateRangePicker` and `Components/FileDropzone`, covering the states in requirement 7.
7. `formatCurrency`, `formatDate`, `formatDateTime` and `formatPlate` behave as before: the existing cases in `frontend/test/format.test.ts` are unchanged (`git diff origin/main -- frontend/test/format.test.ts` shows only additions) and pass.
8. `grep -rniE "PARTICULAR|PUBLICO|PÚBLICO|REMOLQUE|cliente|pedido" frontend/src/components/money-input.tsx frontend/src/components/plate-input.tsx frontend/src/components/file-dropzone.tsx frontend/src/components/combobox* frontend/src/components/date-range-picker* --exclude=*.stories.tsx` finds nothing.
9. `docs/FRONTEND.md` no longer lists these components as "upcoming" and has the "Shared form components" subsection.
10. `git diff --stat origin/main` shows no change under `app/`, `frontend/src/app/`, `frontend/src/features/` or `factory/`.
11. The PR description lists the improvements made over the task and the docs, each with its reason, or says there were none. It also names any added dependency.

## Out of scope
- SignaturePad.
- Any screen, route or feature folder: no point of sale, no filters page, no upload page.
- Wiring the Combobox to a real customer endpoint or any other API, and real file uploads.
- Plate format patterns or lists of plate types in `components/`. They belong to the orders feature later.
- Changing `clean_plate`, `validate_plate` or any other back-end code, `openapi.json` or the generated client.
- Changing `formatCurrency`, `formatPlate` or the existing shared list components, except to share a helper.
- Adding the front-end commands to `factory/checks.sh`, which is a protected path.
- Decimal or negative amounts of money, time-of-day pickers, and multiple-file uploads beyond an optional `multiple` flag.

## Assumptions
- The money and plate helpers go in `lib/format.ts`, because intake allows it and docs/FRONTEND.md says formatting goes through that file.
- `normalizePlate` is a new helper instead of a change to `formatPlate`, because `<Plate>` and the existing tests rely on `formatPlate` keeping inner spaces.
- MoneyInput holds `number | null`, with empty as `null` rather than 0, so a Zod schema for a required field can tell "not typed" from zero.
- MoneyInput accepts only non-negative integers, because COP prices have no cents and the point of sale never enters a negative amount.
- PlateInput's `validate` returns an error message string or `null`, so the copy for each plate type stays in the orders feature.
- PlateInput shows `<Plate>` next to the field instead of restyling the input itself, so the input keeps normal editing and contrast. Without a `plateType`, the neutral `unknown` style is used.
- DateRangePicker values are `YYYY-MM-DD` strings, which is how `formatDate` already treats date-only values and how the API sends dates.
- "Esta semana" runs from Monday to today, not to Sunday, and "Este mes" from the 1st to today, because the screens filter past records. Presets are props, so a screen can pass other ranges.
- FileDropzone's progress is a number from 0 to 100 passed as a prop, and the component never uploads, as intake says.
- `react-day-picker`, added through the shadcn `calendar` primitive, is acceptable as the one new runtime dependency, as intake allows.
