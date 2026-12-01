DECISION: ACCEPT
RISK: medium
SURFACES: ui
RESCOPED: no

## Summary
- Accepted as written: the shared form components MoneyInput, PlateInput, Combobox, DateRangePicker and FileDropzone, with stories and Vitest tests.
- Front end only and presentational: no screens, no API calls, no back-end or schema change.
- Its dependency #125 (the shared list components) is merged, so the Storybook, theme and axe setup it builds on is in place.
- One clarification: `clean_plate` in the back end removes only whitespace, so PlateInput also removes dashes on top of it, as the acceptance criteria ask. The back end is not changed.
- Rated medium risk because the point of sale, the filters and the uploads will all reuse these inputs.

## Scope
Build these components in `frontend/src/components/`, each with Storybook stories for every state in light and dark mode, all passing the existing axe scan:

- **MoneyInput**: Colombian pesos, shows thousands separators (`.`) while typing, keeps the value as an integer number of pesos (or empty), and works as a React Hook Form controlled field (`value`/`onChange`/`onBlur`/`ref`, for example through `Controller`). Reading "130.000" gives 130000 and 130000 shows as "130.000"; the caret does not jump while typing. Display formatting stays consistent with `formatCurrency` in `src/lib/format.ts` (put the parse/format helpers there or next to it).
- **PlateInput**: normalizes as you type: trims, uppercases, removes spaces and dashes (`abc 123`, `abc-123`, ` ABC123 ` all become `ABC123`). An optional `validate` prop (a function from the screen) reports a format error under the field; `components/` holds no plate patterns or plate types. Once the value is valid, it is also shown with `<Plate>` styling (a plate type can be passed in for the color).
- **Combobox**: async search through a function prop (debounced), keyboard navigation (arrows, `Enter`, `Esc`), loading and empty states, and an optional "create" item whose text and callback come from the screen. `cmdk` and the Radix primitives already in `package.json` may be used.
- **DateRangePicker**: presets passed in as props (stories show *Hoy*, *Ayer*, *Esta semana*, *Este mes* and a custom range), dates displayed as `dd/mm/yyyy`, weeks start on Monday, "today" and preset ranges computed in `America/Bogota` regardless of the machine's time zone. Value is a start and end date (date-only). Adding a small calendar dependency (for example `react-day-picker` through shadcn) is acceptable if justified.
- **FileDropzone**: drag and drop or click to choose, accepted types and max size as props, a clear Spanish message under the zone when a file is rejected (wrong type or too large), and an upload-progress state driven by props. It does not upload anything itself.
- All copy is passed in by the screen or given as a neutral Spanish default that follows the UX copy rules in docs/FRONTEND.md ("tú", no voseo, no exclamation marks). Only design tokens; no business words or domain types in `components/`.
- Vitest tests cover plate normalization (the three inputs above), money parsing and formatting ("130.000" <-> 130000), combobox keyboard navigation and selection, and dropzone rejection of a wrong type and an oversized file. Date presets are tested for Monday week start and the Bogota day boundary.
- `npm run lint`, `typecheck`, `test -- --run` and `build` pass in `frontend/`. Update the "upcoming" note in docs/FRONTEND.md ("Folder structure") to list the components as present, and document any API choice that changes a shared rule.

Left out: SignaturePad, any screen or route, wiring the Combobox to a real customer endpoint, real file uploads, and any change to `clean_plate` or other back-end code.

## Why
The request is specific and matches the planned `components/` layer: docs/FRONTEND.md already lists "MoneyInput, PlateInput, DateRangePicker, FileDropzone" as upcoming, and its "Point of sale" section describes the customer combobox, the normalizing plate input and the pedido drop zone. The needed pieces exist (`react-hook-form`, `cmdk`, `radix-ui` in `frontend/package.json`, `formatCurrency`/`formatDate` in `src/lib/format.ts`, `<Plate>` in `src/components/plate.tsx`), and no business rule is needed. Five presentational components is a similar size to #125, which landed as one PR.

## Questions
None.
