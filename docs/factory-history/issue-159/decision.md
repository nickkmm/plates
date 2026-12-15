ESCALATE

## Summary
- Adds a staff declarations review API: `GET /api/declarations`, `GET /api/declarations/{id}` and `PATCH /api/declarations/{id}` (approve, reject, notarized mark and undo), all behind `declarations.review`.
- The flag explanations, the card summary, the reason filter and the notarized rule moved from `routes.py` into `service.py`. The Jinja pages call them and `tests/web/test_declarations.py` passes without edits.
- Gate PASS at 8d6947a (2447 tests). The code and security reviews both PASS with no findings. The contract, client and docs are regenerated or updated.
- Escalated by project rule: these are new permission-gated routes that return personal data and can approve, reject or reassign ownership cards. A person has to check the access rules before merging.

## Why
All 11 acceptance criteria are met, the checks and reviews pass, and the change stays inside intake's Scope: no migration, env var, Docker, CI or dependency change, and the public form is untouched. But the project rules say not to merge until a person has checked any change that touches route permissions. This one adds three `declarations.review` endpoints that expose declarant and owner identity data (document numbers, phones, addresses), and a PATCH that reassigns ownership cards between customers.

## Acceptance criteria
1. List: default stage, six counts, `stage=all`, `stage=bogus` gives 400, `reason=loss`: met (`TestReviewList`, gate PASS).
2. Detail: `flag_details` only while pending, null URLs for unstored files, `pdf_url` only when approved, 404: met (`TestReviewDetail`).
3. Approve, the 409 `review_conflict` for another owner's card, success with `reassign_card_ids`: met (`TestReviewApprove`). `approve_declaration` refuses reassign ids that belong to another declaration (security review note).
4. Reject with a note, blank note gives 400 `invalid_fields`, already reviewed gives 409: met (`TestReviewReject`, `TestAlreadyReviewed`).
5. Notarized mark, second mark keeps the first stamp, undo, 409s: met. I spot-checked it myself. `service.set_notarized` checks approved plus a PÉRDIDA card, refuses the undo once `production_order_id` is set, and returns without writing when the state already matches. The API maps its ValueError to 409 `notarization_conflict`.
6. `invalid_body` cases and 403 `missing_requested_with`: met. I spot-checked `_update_body`: both keys or neither returns None, and strict extra-forbid models handle the rest (`TestReviewErrors`).
7. 401 without a token, 403 for `production`, `Cache-Control: no-store`: met. All three routes use `@permission_required(service.REVIEW_PERMISSION)`, and the blueprint's `after_request` sets no-store.
8. Jinja pages unchanged: met. `tests/web/test_declarations.py` is not in the diff and passes.
9. OpenAPI and client regenerated, operations listed in `test_openapi.py`: met (gate PASS).
10. Running `grep "_flag_details\|_set_notarized" app/declarations/routes.py` finds nothing: met (I re-ran it, exit 1).
11. The `docs/WEB.md` review endpoints table and the `CLAUDE.md` line: met.

## For the human
Recommendation: don't merge yet

The code looks correct and complete, and I found no defect. The project rule asks a person to check changes that touch route permissions and identity data before merging, because a merge deploys to production. Please confirm:

- Access: all three new endpoints accept only `declarations.review`, and `production.view` alone gets 403. The existing download endpoints keep `*PERMISSIONS` unchanged. See `app/declarations/api.py` (around lines 236-370).
- Personal data: the detail returns the declarant's and card owners' full personal data, matching what the Jinja detail already shows to the same role. `submitter_ip` and `user_agent` are left out. Check that you're fine exposing this as JSON to the coming Next.js screen. See `_declaration_out` / `_card_out` in `app/declarations/api.py` and `app/declarations/schemas.py`.
- Ownership reassignment: `PATCH {"status":"approved","reassign_card_ids":[...]}` moves an ownership card to the declared owner, through the existing `approve_declaration`. See `app/declarations/service.py` (around line 677).
- The moved logic: `app/declarations/routes.py` (it now calls `service.flag_details`, `summarize_cards` and `set_notarized`), plus the new SQL in `app/declarations/repository.py` (`count_declarations_by_stage`) and `app/production/repository.py` (`production_order_refs`).
- The issue asks the PR description to list the improvements over the task (criterion 3). Check that PR #251's body does.
