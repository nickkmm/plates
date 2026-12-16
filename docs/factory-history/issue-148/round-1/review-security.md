VERDICT: PASS

## Summary
- Reviewed the two new read-only endpoints (`POST /api/order-drafts`, `POST /api/plate-lookups`) and the logic moved out of the Jinja routes, by reading the code; no tests were run for this review.
- Both endpoints check a permission from the access token (`orders.capture`, `records.view`), the same ones as the pages they mirror, and require `X-Requested-With`.
- Uploads are recognised by content, never stored, capped at 12 MB, and the Excel zip-bomb limits still apply.
- The declaration checks (approved, not attended, notarized) are still re-run by `create_order`, so the draft's `exempt_plates` grants nothing.
- No blocking security problem found.

## Findings
None.

## Notes
- The CSRF exemption of the new blueprint is safe: `_require_requested_with` covers every `/api` POST.
- SQL stays parameterized; the only query change adds `o.production_status` to the selected columns.
- A declaration draft returns the customer's document, phone, email and address. `GET /ingest?declaration_id=` already shows them under the same `orders.capture` permission, and the API answer is `Cache-Control: no-store`.
- Pre-existing, not made worse: `logger.exception` on a parser crash reaches Sentry, and `sentry_sdk.init` in `app/web/app.py` does not turn off `include_local_variables`, so stack-frame variables could carry pedido data (names, ID numbers, phones). Consider turning it off in a separate issue.
- Pre-existing: PDF parsing has no page limit beyond the 12 MB cap, and both endpoints are unthrottled. Only signed-in staff with the permission can reach them.
- No secrets, business data or new dependencies in the diff.
