VERDICT: PASS

## Summary
- Round 2 only adds commit d1e80f4, which fixes the formula-injection finding from the security review.
- `_workbook` in app/orders/service.py now sets `data_type = "s"` on the text columns (2, 3, 4, 7, 8, 9: Orden, Cliente, Ciudad, Forma de pago, Estado, Posible duplicado). That matches EXPORT_HEADERS, so values starting with `=` stay literal strings.
- A new test, `test_text_is_never_a_formula`, seeds `=2+2`, `=1+1` and `=HYPERLINK(1)` and checks `data_type == "s"` on the reloaded workbook. docs/WEB.md notes the behaviour.
- Checks passed on d1e80f4 and nothing else changed.

## Findings
None.

## Notes
- `_EXPORT_TEXT_COLUMNS` holds hard-coded column numbers that must stay in step with EXPORT_HEADERS. The comment says so, which is enough for now.
- `_blank` is still defined in both api.py and service.py (carried over from round 1, not blocking).
