VERDICT: PASS

## Summary
- Adds two read-only endpoints, `GET /api/cash-summary` (JSON) and `GET /api/cash-summary/pdf`. Both sit behind `@permission_required("cash_summary.view")`, the same permission the Jinja `/cuadre` routes use, so no role gains access to anything new.
- Moves the two cuadre SQL queries unchanged into `app/orders/repository/plates.py`. They stay fully parameterized with psycopg named placeholders. No f-strings or user input reach the SQL.
- The `from`/`to` input is checked strictly: it must match the exact `YYYY-MM-DD` regex and pass `date.fromisoformat`, and `from > to` is rejected. Errors answer 400 with fixed Spanish messages and nothing echoed back or leaked.
- The responses are `Cache-Control: no-store`, and the PDF goes out as an attachment with `nosniff` and a file name built only from parsed dates. No customer personal data is added to the output.
- No secrets, `.env`, data files or new dependencies are in the diff.

## Findings
None.

## Notes
- `csrf.exempt` on the blueprint is safe: both endpoints are GET-only and change no data. The access cookie plus the permission check gate them, and tests cover the 401 (no token) and 403 (production user) cases on both URLs.
- The JSON exposes `missing_price.orders[].id` and `order_number`. These are internal order identifiers that cash_summary.view holders already see on `/cuadre`. No customer names, documents, phones or plates are returned.
- Pre-existing, not made worse: the date range has no upper bound on its length. Someone with cash_summary.view can ask for a very wide range, which means one grouped aggregate query and a PDF render. This matches `/cuadre` today and is only reachable by authenticated staff. Consider a maximum span later if the PDF for huge ranges becomes costly.
