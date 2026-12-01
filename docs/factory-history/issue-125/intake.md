DECISION: ACCEPT
RISK: medium
SURFACES: ui
RESCOPED: no

## Summary
- Accepted as written: the shared list building blocks (DataTable, FilterBar, SidePanel, PageHeader, EmptyState, StatusBadge, ConfirmDialog, Skeleton variants, KeyboardHint, toast helpers with Undo).
- Front end only and presentational: no API calls, no screens, no back-end or schema change.
- Its dependency #124 (design tokens, Storybook themes and axe scan) is merged, so the base it builds on exists.
- Rated medium risk because every future list screen will reuse these components, not because anything sensitive changes.

## Scope
Build these presentational components in `frontend/src/components/`, each with Storybook stories for its states in light and dark, all passing the existing axe scan of every story:

- **DataTable** (TanStack Table, already a dependency): typed columns passed in, sorting by clicking a column header, column visibility, optional row selection, row click callback, sticky header, skeleton rows while loading, an empty-state slot and an error slot. Stories: default, loading, empty, error, long text, and 1 000 rows that stay smooth to scroll and sort. Narrow screens use one documented behaviour (horizontal scroll or stacked rows).
- **FilterBar**: a persistent row of filter controls passed in by the screen, a search input, and a "clear filters" action. Values and change handlers come from props so screens can bind them to `nuqs`. The bar stores no state of its own.
- **SidePanel** (shadcn `Sheet`): opens over the list without losing its scroll position, traps focus, closes with `Esc` and gives focus back when it closes. Open and closed come from props; keeping that state in the URL is left to each screen.
- **PageHeader** (title and actions), **EmptyState** (one line and one action), **StatusBadge** (maps a status to a tint, always shows the text), **ConfirmDialog** (destructive actions only: a title, a description of exactly what will be lost, a destructive confirm button and cancel; `Esc` cancels), **Skeleton** variants, and **KeyboardHint** (shows a shortcut, for tooltips).
- **Toasts**: `toastSuccess(message, { undo })` and `toastError(message)` helpers on top of `sonner`. When `undo` is given, the toast shows an Undo button that calls the callback. Reuse the `Toaster` already in `src/app/providers.tsx` (or replace it with a themed wrapper), never mount two.
- All copy, including button labels like "Limpiar filtros" or "Deshacer", is passed in by the screens, or given as a neutral prop default. `components/` has no business words, API calls or domain types (docs/FRONTEND.md rule 2), and only uses design tokens.
- Vitest tests cover DataTable sorting, row click and selection, ConfirmDialog focus and `Esc`, SidePanel focus handling, and the Undo callback.
- `npm run lint`, `typecheck`, `test -- --run` and `build` pass in `frontend/`. Update `docs/FRONTEND.md` if a component's API or the narrow-screen choice changes a shared rule.

Left out: form inputs (MoneyInput, PlateInput, DateRangePicker, FileDropzone are the next task), any screen or route, server-side pagination or sorting, and row virtualization unless the 1 000-row story actually needs it.

## Why
The request is specific, matches the planned `components/` layer in docs/FRONTEND.md ("Folder structure", rules 1 to 5, UX principles 4 to 6), and needs no business decision. Its dependencies are already in place: `@tanstack/react-table`, `sonner`, `radix-ui` and `nuqs` are in `frontend/package.json`, `Toaster` is mounted in `src/app/providers.tsx`, and Storybook with the theme switcher and axe scan came in #124. It is a lot of components, but each is small and presentational, so it can be built and reviewed as one PR.

## Questions
None.
