VERDICT: PASS

## Summary
- The branch matches the 16 requirements of spec.md; no blocking bug found in the diff at ea91060.
- The editor is shared, not copied: `PortalPedidoProvider` holds the `target` and the line mutations pick the endpoint from it. `SubmitDialog` and `ResendDialog` share `PaymentDialog`.
- 409 `pedido_not_editable` and a deleted line refresh the pedido and don't leave the page blocked.
- No API, schema or migration change; `docs/FRONTEND.md` and `docs/CUSTOMER_PORTAL.md` are updated.

## Findings
None.

## Notes
- Read from the code and tests. No suite was rerun; `checks.md` reports CI and the repo rules as passed.
- Test gap: nothing covers adding or deleting a line on a returned pedido (`frontend/src/features/portal/api/use-line-mutations.ts`, numeric target), nor `pedido_not_editable` on those two writes. Only the line edit and the resend are tested. The code reads correct and the paths are typed, and no acceptance criterion asks for it, so it doesn't block. Two short vitest cases would close it.
- Test gap: requirement 5 (refetch on window focus) has no test. It is one query option in each hook.
- `use-resubmit-pedido.ts`: a 409 `empty_pedido` (a colleague deleted every line meanwhile) keeps the message in the dialog but doesn't reload the pedido, so the old lines stay until the window regains focus. Spec requirement 11 names only `pedido_not_editable`.
- The open pedido changes slightly: saving a line that no longer exists now closes the edit with a toast and reloads, where it used to show a banner, and its load error is now `role="alert"`. Both are improvements.
