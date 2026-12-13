VERDICT: PASS

## Summary
- Customer edits now refuse a document number with no type (`_validate`), and a type with no number still passes. The rule reaches PATCH and the screen through `update_customer`.
- Migration 0020 is a new file with two idempotent UPDATEs that follow the spec's NIT/CÉDULA rule. `init.sql` records it and the schema test applies it twice.
- `POST /ingest` checks the document type and number before `_rows_from_form`, any duplicate check or write. It keeps the sticky form and `declaration_id`, and shows a field error under each missing control. The locked number now posts through a hidden mirror.
- The customers list has two columns, the panel summary is split, `formatDocument` is removed and `lacksData` counts the type.
- Tests and docs cover every spec item. The existing /ingest tests got document defaults and no assertion was weakened. I did not re-run the suite, as instructed.

## Findings
None.

## Notes
- The `_validate` docstring line about the document number is a bit long, which is cosmetic only.
- The two /ingest messages use voseo and the customer-edit message uses "tú", as the spec assumed.
