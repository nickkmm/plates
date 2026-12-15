VERDICT: PASS

## Summary
- Round 2 fixes round 1's only finding, formula injection in the Excel export. `_workbook` now marks every text column (Orden, Cliente, Ciudad, Forma de pago, Estado de producción, Posible duplicado) `data_type = "s"`.
- I checked this with the worktree's openpyxl: `=1+1` and `=HYPERLINK(...)` cells marked this way are saved as `t="inlineStr"` with no `<f>` element. Excel shows them as text and never runs them.
- The columns not covered (Fecha, Placas, Total) only hold dates and numbers the code computes, never user text.
- Nothing else changed since round 1. Access control, bound SQL parameters and `no-store` stay as reviewed.

## Findings
None.

## Notes
- Round 1 finding 1 (app/orders/service.py `_workbook`) is fixed and covered by `TestExport::test_text_is_never_a_formula`.
- Round 1's notes still apply and none of them block: `orders.capture` alone sees an order's list row when it gives an exact plate or order number, as the spec intends. `%`/`_` in `customer`/`q` only widen matches for users who can read every order anyway. The detail's customer personal data goes to the same `records.view` holders the /records detail already serves.
