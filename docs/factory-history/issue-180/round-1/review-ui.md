VERDICT: PASS

## Summary
- The screen reuses the Split Pane of `/declarations` and the shared `PageHeader`, `StatusBadge`, `Plate`, `EmptyState`, `FormBanner`, `Button` and `Dialog`.
- Colours come only from the tokens; there are no hex values, gradients, blur or decorative pills. Yellow is kept for *Crear pedido*, the selected row and the plates.
- Type stays at 14 px or more for content, with weights 400, 500 and 600; 12 px is used only for the tab counts.
- Nothing in the code overflows at 375 px: the rows wrap, the tabs scroll in their own strip, and the Playwright spec checks the list and the open pedido at that width.

## Findings
None.

## Notes
- Judged from the code: the factory has no browser. No 21st.dev search was run; the layout was compared with the references described in `spec.md`.
- `TextLink` repeats the link classes already in `customer-name.tsx` and `order-block.tsx` of `features/declarations`, and `PedidoTabs` is close to a copy of `StageTabs`. Both could move to `src/components/` later.
- When no line has a tariff, the total reads "$ 0" with "No incluye las líneas sin tarifa." below. It is what the spec asks for; "Sin tarifa" would read better.
