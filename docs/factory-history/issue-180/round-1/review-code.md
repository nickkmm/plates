VERDICT: CHANGES

## Summary
- The backend (one query through the existing gateway, permission-gated), the shared prefill path, the docs and the import boundary match the spec.
- One bug: every date and time on the new screen is wrong by 5 hours for staff in Colombia. The tests hide it because their fixtures don't look like the API's answer.
- `GET /api/customer-pedidos`, its detail, `POST /api/order-drafts` and `GET /api/dashboard` were called on a server run from the worktree and answered as documented.

## Findings
1. `frontend/src/features/customer-pedidos/components/pedido-row.tsx:39` and `pedido-facts.tsx:14`: "date sent" (requirement 5) and "who sent, returned and attended it, and when" (requirement 6) are shown 5 hours late.
   - **Cause:** the API sends naive UTC with no offset (`"submitted_at":"2026-12-21T20:24:39.768765"`, the same in `audit.*.at`). `formatDateTime` passes it to `new Date()`, which reads a string without an offset as the browser's local time.
   - **Checked:** with Node in America/Bogota, that value formats as `21/12/2026, 20:24`; the right time is `15:24`. Anything sent after 19:00 in Colombia shows the next day's date. *Inicio* shows the same event correctly, because `app/dashboard/service.py` adds the offset, so the two screens disagree.
   - **Why the tests pass:** `customer-pedidos.test.tsx` and `e2e/customer-pedidos.spec.ts` use values ending in `Z`, which this API never sends.
   - **Fix:** in `frontend/src/lib/format.ts` (`bogotaParts`), read a date-time without an offset as UTC. The same defect already affects the other screens that format naive values, such as `/declarations`, and this corrects them too. Add a case without an offset to `format.test.ts`, and make this screen's fixtures match the API's format, asserting the time shown.

## Notes
- `customer-pedidos.test.tsx` stubs the return's `409` with the code `invalid_transition`; the API sends `pedido_not_returnable`. The screen only reads the status, so nothing breaks.
- The test "shows the note and who returned it, and the order that attended one" never opens an attended pedido.
- No Vitest covers a successful save from a customer pedido: the toast "El pedido de cliente P-... quedó atendido." and the refresh of its queries. The stack test checks only "Pedido ... guardado".
- `linkedSource` falls back to the id when the draft has no `client_order_number`. The API always sends it for a customer pedido, so the fallback never runs.
- Acceptance criterion 14 is partly met: the three components that fetch have no story, as in `features/declarations`. `build.md` and the PR body say so.
