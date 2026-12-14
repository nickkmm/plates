ESCALATE

## Summary
- Builds `features/production`, which exports `DeliveryPanel` (a slide-over to sign and deliver one ready order) and `useDeliverOrder` (the multipart POST, plus a toast with *Deshacer* that sends the undo event). Neither is mounted on a screen yet; that is left to later tasks.
- On the back end, `GET /api/production-orders/{id}` now also returns the nullable, read-only `received_by` field, used to prefill the name. `openapi.json`, `schema.d.ts` and `docs/WEB.md` are updated to match.
- `ApiError` now keeps `currentStatus` from a 409 response, so the panel can show the order's current status in its banner.
- Round 1: the gate passed (2372 pytest tests) and all three reviews passed with no findings. I re-ran the new Vitest files myself and all 13 tests passed.
- Escalated only because a person always merges in this project. The change hits none of the triggers for extra human checks.

## Why
Every acceptance criterion is met, the final round is `GATE: PASS` with three `VERDICT: PASS` reviews, and the change stays inside intake's Scope. The only back-end change returns a column that is already stored. There is no migration, no write path, no auth, prices, cuadre, declaration form, environment variable or deploy config change, and `docs/WEB.md` is updated. The one edit outside the spec is a small, justified fix to the Storybook a11y scan (`frontend/e2e-storybook/stories.spec.ts`). It is not CI configuration.

## Acceptance criteria
1. `received_by` on the order detail, in openapi.json, with gen:api:check passing: met. The diff adds the field to the record, the SELECT, the schema and `_order_out`, and `test_received_by_is_the_stored_name_or_null` covers it. The gate's full pytest run passed.
2. `ApiError.currentStatus` with a test: met. I read the diff, and `test/api-errors.test.ts` passed when I re-ran it.
3. `delivery-panel.test.tsx` with cases (a) to (e): met. I re-ran it and it passed. I also read the footer: *Confirmar entrega* is disabled until `canConfirm` is true and the order is `ready`.
4. `index.ts` exports `DeliveryPanel` and `useDeliverOrder`, and lint (boundaries) passes: met. I checked with grep (lines 2 and 4). build.md reports that lint passes.
5. The context exports only its Provider, `useDeliveryDraft` and a type, not the raw context: met. I checked with grep.
6. Stories for the five states in light and dark, with a11y passing: met according to build.md (561 a11y checks passed). review-ui confirms the stories exist.
7. No hex colours or `style=` in `features/production`: met according to build.md's grep, and review-ui confirms it.
8. FRONTEND.md, MIGRATION_PLAN.md and WEB.md are updated: met. The WEB.md row is in the diff, and the other two files are in the diffstat.
9. The PR description lists the improvements over the issue: met according to build.md. I did not open the PR to check.

## For the human
Recommendation: merge

All the checks pass, and none of the triggers for extra human checks applies: no migration, no environment or Docker change, no auth or roles, no prices or cuadre, and no change to the public declaration form. Before merging, please:
- Confirm you are happy that the order detail API now returns `received_by`, the name of the person who will pick the order up. The name was already stored, and the endpoint's existing permissions still apply. See `app/production/repository.py`, `app/production/schemas.py` and `app/production/api.py`.
- Accept the new copy chosen in the spec: the help line "Firma con el dedo o el lápiz dentro del recuadro.", the pending label *Entregando...* (review-ui suggests the single "…" character instead), and the conflict banner "Este pedido ya no está listo para entregar. Estado actual: <estado>."
- Optionally look at `frontend/e2e-storybook/stories.spec.ts`, the small fix to the a11y scan for stories pinned to dark mode.
- The main files are `frontend/src/features/production/components/delivery-panel.tsx` and `frontend/src/features/production/api/use-deliver-order.ts`.
- Nothing is mounted on a screen yet, so do the end-to-end browser check of the delivery flow when the board or point-of-sale task wires the panel in.
