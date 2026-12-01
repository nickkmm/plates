STATUS: READY

# Build: Shared list components: DataTable, FilterBar, SidePanel, states and toasts

## Summary
- Adds the shadcn primitives Sheet, AlertDialog, Checkbox, DropdownMenu, Skeleton, Table and Tooltip to `frontend/src/components/ui/`.
- Adds the shared list composites, each with stories: DataTable, FilterBar, SidePanel, PageHeader, EmptyState, StatusBadge, ConfirmDialog, skeleton variants, KeyboardHint, a themed Toaster and toast helpers with Undo.
- `providers.tsx` mounts the themed Toaster. `docs/FRONTEND.md` records the horizontal-scroll choice for narrow screens and the component APIs.
- Round 2: the FilterBar story's filter Select is now 44px like the search and the clear button, and docs/FRONTEND.md tells screens to size their filters that way. The Storybook axe scan now retries when it runs into the a11y addon's own run.
- Lint, typecheck, Vitest (38 tests), the Next build, the Storybook axe scan (121 passed) and `factory/checks.sh` all pass. Draft PR #206.

## Changes
- `frontend/src/components/ui/{alert-dialog,checkbox,dropdown-menu,sheet,skeleton,table,tooltip}.tsx`: generated with `npx shadcn add`; button.tsx was not overwritten. Hand fixes: AlertDialogCancel uses the `ghost` variant (no `outline` here), the Sheet close button uses `size="icon"` and takes a `closeLabel` prop instead of hard-coded English copy, the right-side Sheet is full width on narrow screens (`sm:max-w-md` above that), and the Checkbox hit area is 44px.
- `frontend/src/components/data-table/`: `data-table.tsx` (props, controllable state, layout), `data-table-head.tsx` (sticky header, sort button, `aria-sort`), `data-table-body.tsx` (rows, `onRowClick` on click/Enter, error/loading/empty), `data-table-columns-menu.tsx` (column visibility), `selection-column.tsx` (checkbox column), `features.ts` (TanStack v9 features, `DataTableColumnDef`, `createDataTableColumnHelper`), `use-controllable-state.ts`, `index.ts`, `data-table.stories.tsx`.
- `frontend/src/components/filter-bar.tsx`, `side-panel.tsx`, `confirm-dialog.tsx`, `page-header.tsx`, `empty-state.tsx`, `status-badge.tsx`, `skeleton-variants.tsx`, `keyboard-hint.tsx`, each with `*.stories.tsx`. `use-return-focus.ts` returns focus to whatever opened the panel or dialog, because Radix only does this for its own Trigger.
- `frontend/src/components/toast.ts` (`toastSuccess` with `undo`, `toastError`), `toaster.tsx` (next-themes theme, token colors, Spanish region label), `toast.stories.tsx`.
- `frontend/src/app/providers.tsx`: imports `Toaster` from `@/components/toaster` instead of `sonner`.
- `frontend/test/{data-table,confirm-dialog,side-panel,filter-bar,toast}.test.tsx`: new tests. No jsdom polyfills were needed.
- `docs/FRONTEND.md`: folder-structure list and a new "Shared list components" section. Round 2 adds that filter controls passed to FilterBar are 44px (`h-11`; a `SelectTrigger` needs `data-[size=default]:h-11`).
- `frontend/e2e-storybook/stories.spec.ts` (round 2): when axe reports "Axe is already running" (the Storybook a11y addon is still scanning a slow story), the scan waits 500 ms and tries again, up to 5 times. Any other error, and any violation, still fails the test.

## Acceptance criteria
1. [x] Files exist with stories next to them: `git ls-files src/components` lists data-table/ (data-table.stories.tsx), filter-bar, side-panel, page-header, empty-state, status-badge, confirm-dialog, skeleton-variants, keyboard-hint, toast.ts and toaster.tsx (both covered by `toast.stories.tsx`, which mounts the Toaster), each `*.tsx` with its `*.stories.tsx`, plus the 7 new `ui/` primitives.
2. [x] Component size: `wc -l` puts the largest non-ui component at `data-table/data-table.tsx` with 144 lines; every other component file is 108 lines or fewer.
3. [x] `grep -rnE "#[0-9A-Fa-f]{3,8}\b|style=\{|@/lib/api|@/features" src/components` prints nothing.
4. [x] The business-word grep with `--exclude=*.stories.tsx` prints nothing.
5. [x] `grep -n Toaster frontend/src/app/providers.tsx` prints `7:import { Toaster } from "@/components/toaster";` and `20: <Toaster />`. Nothing is imported from sonner any more.
6. [x] `npm run test -- --run`: 11 files, 38 tests pass. They cover DataTable sorting with `aria-sort`, row click by mouse and `Enter`, single-row and select-all selection, and the loading, empty and error slots; ConfirmDialog focus on Cancel at open, `Esc` cancelling without `onConfirm`, and confirm calling `onConfirm`; SidePanel focus moving inside, `Esc` calling `onOpenChange(false)` and focus returning to the trigger; FilterBar search and clear; Undo called exactly once even when clicked twice. `test/page.test.tsx` still passes.
7. [x] `npm run build-storybook && npm run storybook:a11y`: 121 passed. That includes every story from requirement 11 in light and dark: DataTable Default/Sortable/WithSelection/ColumnVisibility/Loading/Empty/Error/LongText/ManyRows (1 000 rows)/Narrow, FilterBar ×3, SidePanel Open/FromLongList, PageHeader ×3, EmptyState ×2, StatusBadge ×3, ConfirmDialog Open/Loading, Skeleton ×3, KeyboardHint ×3 and Toast.
8. [x] A one-off Playwright run against the static Storybook on port 5400 (spec deleted afterwards) gave these results:
   - **Narrow:** at a 400px viewport the table container scrolls (scrollWidth 624 > clientWidth 318) while the page does not (document scrollWidth 400 = clientWidth). A screenshot after scrolling sideways shows the header row.
   - **ManyRows:** after scrolling the container down by 3000px, the header's top sits at the container's top (17 vs 16 px). A header click sorts 1 000 rows in about 0.1 s with `aria-sort="ascending"`.
   - **SidePanel FromLongList:** `window.scrollY` was 2138 before opening, while open and after `Esc`, and focus returned to the "Pedido 4150" button.
   - **Portalled content:** the same run also scanned what the scan of `#storybook-root` alone misses (the open ConfirmDialog, SidePanel and tooltip, and the visible toasts) in light and dark, with no violations. Page-level rules such as landmark-one-main and page-has-heading-one were disabled because they don't apply to a story.
9. [x] `grep -n "horizontal" docs/FRONTEND.md` matches the new "Narrow screens: horizontal scroll" bullet. The folder-structure block lists the existing composites, with MoneyInput, PlateInput, DateRangePicker and FileDropzone marked as upcoming.
10. [x] The PR #206 description has an "Improvements over the issue and docs" section, each item with its reason: focus return, the darker success badge text, the 44px hit areas, the Spanish toaster label, no shadcn Table wrapper, and ConfirmDialog staying open while loading.

## Validation
- `cd frontend && npm ci`: ok.
- `npm run typecheck`: pass.
- `npm run lint` (boundaries included): pass.
- `npm run test -- --run`: pass, 38 tests.
- `npm run gen:api:check`: pass.
- `npm run build`: pass.
- `npm run build-storybook`: pass.
- `npm run storybook:a11y`: pass, 121 tests. In round 2 it passed twice in a row after the retry fix.
- Ad hoc Playwright verification (criterion 8 and the portalled axe scan): pass, 13 tests.
- `bash factory/checks.sh` from the worktree: exit 0. Ruff, mypy and pytest passed (713 passed); the Postgres tests were skipped locally because no DB was up, and this branch changes no Python.

## Log
### Round 1
- Set up the worktree: `.venv` with requirements-dev, then `npm ci` in `frontend/`.
- Added the primitives with the shadcn CLI and answered "no" to overwriting button.tsx. Then fixed what didn't fit this repo: a missing `outline` variant, the `icon-sm` size, the English "Close" text, the panel width and the checkbox hit area.
- Built DataTable on TanStack Table v9 (`useTable`, `tableFeatures`, `createSortedRowModel`, `FlexRender`), read from the installed package's types and skills. The shadcn `Table` wrapper is not used because its `overflow-x-auto` div breaks the sticky header.
- The first test run showed Radix only returns focus to its own Trigger, so I added `use-return-focus.ts` for SidePanel and ConfirmDialog.
- Light-mode success text on its tint is 3.7:1, so StatusBadge darkens it with `color-mix` in light mode only. The tokens are unchanged.
- Committed in 5 commits, pushed, and opened draft PR #206.

### Round 2
- review-ui finding 1 (FilterBar mixed a 32px Select with the 44px search and clear button):
  - The story's `SelectTrigger` now has `data-[size=default]:h-11`. A plain `h-11` loses to the trigger's `data-[size=default]:h-8`.
  - docs/FRONTEND.md, "Shared list components", now says that filter controls passed as `children` are 44px tall.
  - Checked with Playwright on the built Storybook at 390px wide: the select, the search input and the clear button are each 44px tall.
- review-code and review-ux passed with no findings. Their notes (the duplicate group and table label, the `bg-black/10` overlay, the dark-mode Undo fill, the row with no role) were left as they are.
- While re-running `npm run storybook:a11y`, one or two DataTable stories failed on each run with "Axe is already running". No violation was reported: the scan was colliding with the run of the Storybook a11y addon (addon-a11y) on stories that are slow to render. I made the scan in `e2e-storybook/stories.spec.ts` retry on that one error. After the fix it passed 121/121 twice.
- Lint, typecheck, Vitest (38 tests) and `factory/checks.sh` pass. Pushed 2 commits to PR #206.
