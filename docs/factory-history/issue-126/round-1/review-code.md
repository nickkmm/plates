VERDICT: PASS

## Summary
- Adds MoneyInput, PlateInput, Combobox, DateRangePicker and FileDropzone with stories and tests, plus the money, plate and Bogota date helpers.
- The helpers match the spec: `formatCurrency` shares `groupThousands` and its output is unchanged, and `normalizePlate` is a separate helper.
- The components keep to the layering. Domain words, plate patterns and presets are props, and the copy follows the Spanish default rules.
- The primitives (popover, command, calendar) and the one new dependency, `react-day-picker`, are the ones the spec allows. Docs are updated.
- I read the code and the build and gate records only. The gate (`checks.sh`) passed, and the build reports the front-end tests, lint, typecheck, build and a11y scan all passing. I did not re-run any of them.

## Findings
None.

## Notes
- MoneyInput does not cap the value. A pasted string of more than 15 digits exceeds `Number.MAX_SAFE_INTEGER` and loses precision. This is unlikely for COP prices, but a screen's schema should set a maximum.
- DateRangePicker calls `onChange` after the first click of a custom range, with from equal to to, then again after the second click. This is fine for a controlled value, but a filter screen that fetches on every change will fetch twice.
- `ui/calendar.tsx` is 232 lines. It is a generated shadcn primitive, so the 150-line guideline reasonably does not apply to it.
