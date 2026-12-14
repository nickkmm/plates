STATUS: READY

# Build: Delivery panel and useDeliverOrder

## Summary
- `GET /api/production-orders/{id}` answers `received_by` (nullable, read-only) to prefill the recipient's name.
- `ApiError` now has `currentStatus` from a 409 `StatusConflictResponse`.
- New `features/production` exports `DeliveryPanel`, `useDeliverOrder`, `useProductionOrder`, `productionKeys` and `PRODUCTION_STATUS_LABELS`. The panel shows a 409 banner and refetches the order, puts each 400 message under its field, and shows a toast with *Deshacer*.
- Added Vitest cases (a) to (e), DeliveryForm stories in light and dark, and doc updates. Fixed a race in the Storybook a11y scan that showed up for Dark-pinned stories.
- Draft PR: https://github.com/nickkmm/plates/pull/246

## Design plan (frontend-design)
- **Surface:** a slide-over (`SidePanel`), not a page. The body follows page pattern 3 (Form): order summary, then the fields in one column, then a fixed footer with the primary action. No route is added.
- **Colour:** tokens only. The summary sits on an L1 surface (`bg-muted/40`, `border`). Plates use the `<Plate>` colours (yellow, grey-white, green). *Confirmar entrega* is the solid `primary` (brand yellow) and *Cancelar* is ghost. The banner uses `danger`/`danger-tint`. Dark mode comes from the same tokens.
- **Type:** the system stack. The order number is text-sm semibold, the customer is muted, and labels are font-medium. No eyebrows and no all-caps labels added.
- **Wireframe:**
```
| Entregar pedido 8001        [x] |  <- SidePanel header (title + customer)
|---------------------------------|
| [banner when not ready / error] |
| +-----------------------------+ |
| | Pedido 8001                 | |
| | TRANSITOS SAS               | |
| | [ABC123] [XYZ99D] [R12345]  | |
| +-----------------------------+ |
| Nombre de quien recibe          |
| [______________________]        |
| Documento (opcional)            |
| [______________________]        |
| Firma de quien recibe           |
| +-----------------------------+ |
| |   (h-52 pad, dashed line)   | |
| +-----------------------------+ |
| Firma con el dedo...  [Borrar]  |
|---------------------------------|
|        [Cancelar] [Confirmar entrega] | <- fixed footer, outside the scroll
```
- **Memorable element:** the plates drawn as real plates over the signature box. Everything else stays quiet.
- **References used (spec):** 21st Signature Pad by vamsiy78 (label/box/help+clear row), Liro UI signature pad by uvain (one primary confirm and a secondary cancel in a footer), shadcnspace sheet-02 (fixed header and footer around a scrolling body), sopo sheet (action at the bottom for thumb reach), anubra266 signature pad (plain box, dashed baseline, no tool clutter).
- **Generic tells checked:** no middle-dot meta strings, no arrow suffixes, no numbered markers, no gradients. The plates are not identical cards with shadows.

## Changes
- `app/production/repository.py`: `ProductionOrderRecord.received_by`, and the column is read in `get_production_order`.
- `app/production/schemas.py`: `ProductionOrderOut.received_by: str | None`.
- `app/production/api.py`: `_order_out` passes `received_by`.
- `tests/api/test_production_api.py`: `DETAIL_KEYS` includes `received_by`, plus a new `test_received_by_is_the_stored_name_or_null`.
- `openapi.json` and `frontend/src/lib/api/schema.d.ts`: regenerated.
- `frontend/src/lib/api/errors.ts`: `ApiError.currentStatus`, set by `apiErrorFromBody` when `current_status` is a string. `frontend/test/api-errors.test.ts`: a new case for it.
- `frontend/src/features/production/`:
  - `schemas.ts`: types, `PRODUCTION_STATUS_LABELS`, `deliveryFormSchema` (Zod, with the API's messages) and `notReadyMessage`.
  - `api/production-keys.ts`, `api/use-production-order.ts`, `api/use-deliver-order.ts`.
  - `context/delivery-draft-context.tsx`: `DeliveryDraftProvider` and `useDeliveryDraft` (throws outside the provider, memoized value, raw context not exported).
  - `components/delivery-order-summary.tsx`, `delivery-form.tsx`, `delivery-form-footer.tsx`, `delivery-panel.tsx`, `delivery-form.stories.tsx`.
  - `index.ts`.
- `frontend/test/delivery-panel.test.tsx`: cases (a) to (e).
- `frontend/e2e-storybook/stories.spec.ts`: a story whose name ends in "Dark" (pinned `globals: { theme: "dark" }`) is expected dark in both runs, and the scan waits for running CSS transitions to end (`Promise.allSettled`). Before this, the light run scanned while the theme switch was still in progress and failed on contrast that never appears once the switch ends.
- `docs/WEB.md`, `docs/FRONTEND.md`, `docs/MIGRATION_PLAN.md`.

## Acceptance criteria
1. [x] `received_by` on the detail: `factory/bin/gate 049 --quick tests/api/test_production_api.py tests/api/test_openapi.py` gives 105 passed. This includes `test_received_by_is_the_stored_name_or_null` (selected by `-k received_by`) and `test_openapi.py`. `openapi.json` lists `received_by` in `ProductionOrderOut`. `npm run gen:api:check` printed "schema.d.ts matches openapi.json."
2. [x] `npx vitest run test/api-errors.test.ts` passes, with "keeps the current_status of a status conflict" (`currentStatus === "delivered"`, and undefined when the key is missing or not a string).
3. [x] `npx vitest run test/delivery-panel.test.tsx`: 5 passed, one per case (a) to (e):
   - (a) the enable rule
   - (b) the prefill
   - (c) the 409 banner with *Entregada*, and `detailGets === 2`
   - (d) the multipart Content-Type, the four FormData fields with `firma.png` as the signature name, the toast, and *Deshacer* posting `{type: "undo", expected_status: "delivered"}`
   - (e) the 400 message as the accessible description of *Nombre de quien recibe*
4. [x] `grep -n "DeliveryPanel\|useDeliverOrder" frontend/src/features/production/index.ts` gives lines 2 and 4. No file outside `features/production` imports its subfolders (grep). `npm run lint` (boundaries) passes.
5. [x] `grep -n export` on `delivery-draft-context.tsx` shows only `DeliveryDraft` (type), `DeliveryDraftProvider` and `useDeliveryDraft`.
6. [x] `Features/Production/DeliveryForm` has Empty, Filled, Submitting, Conflict and FieldErrors, plus their Dark variants. The screenshots show plates in their type colours and *Confirmar entrega* disabled in Empty. `npm run build-storybook` + `npm run storybook:a11y`: 561 passed (all stories, light and dark).
7. [x] `grep -rnE "#[0-9a-fA-F]{3,6}\b|style=" frontend/src/features/production --include=*.tsx` finds nothing.
8. [x] The docs mention `DeliveryPanel`/`useDeliverOrder` (FRONTEND.md, Production), "delivery panel ... in #142" (MIGRATION_PLAN.md) and `received_by` (WEB.md, GET detail row).
9. [x] PR #246 has an "Improvements over the issue" section, with a reason for each item.

## Validation
- `factory/bin/gate 049-build-the-delivery-panel --quick tests/api/test_production_api.py tests/api/test_openapi.py`: PASS (ruff, mypy, 105 tests).
- `npm run lint`: pass. `npm run typecheck`: pass. `npm run test -- --run`: 34 files, 273 tests passed. `npm run gen:api:check`: pass.
- `npm run build-storybook` + `npm run storybook:a11y`: 561 passed.

## UX audit
```text
# UX audit
Scope: frontend/src/features/production/** (DeliveryForm, DeliveryFormFooter, DeliveryOrderSummary, DeliveryPanel)
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no glass, gradients, eyebrows, middle dots or arrows (screenshots + code)
2 pass: slide-over (SidePanel), no modal or stacked modal
3 n/a: no single-field rename
4 n/a: no destructive action (the delivery is reversible through Deshacer in the toast)
5 pass: Confirmar entrega, Cancelar, Borrar firma, Reintentar, Cerrar; banner and errors say how to recover (API copy)
6 pass: RHF mode "onTouched" (validates on first blur, then on change); a server error clears on revalidation; the signature error clears when the pad changes
7 pass: no new motion (Button spinner already has motion-reduce)
8 pass: slide-over whose body follows pattern 3, Form (spec requirement 1)
9 pass: scrollWidth = clientWidth at 375 and 1280; every input and button is 44px tall (measured)
10 pass: screenshots show an L1 summary surface, a clear hierarchy and labelled fields

## Visual
Screenshots (scratchpad): empty-375, empty-1280, filled-375, filled-dark-1280, conflict-375, field-errors-dark-375, submitting-1280
60-30-10: neutral background and surfaces about 60%, muted summary and borders about 30%, yellow primary and plates about 10%
Glyph / paint issues: none

## Domain skills
forms | pass*, see the note | blur-first validation; the submit button is disabled by spec (docs/FRONTEND.md wins over the skill)
labels | pass | visible labels on both inputs and the pad, "(opcional)" on Documento, no placeholders
verbs | pass | verb-first, sentence case, no OK/Submit
errors | pass | Spanish API messages that say what to do; no blame
surfaces | pass | slide-over, Esc/close restore focus (SidePanel)
keyboard | pass | native inputs and buttons; focus ring visible (screenshot of the focused Documento)
viewports | pass | no overflow at 375; 44px targets; footer outside the scroll area (SheetFooter)
loaders | pass | SkeletonBlock "Cargando pedido"; inline spinner and "Entregando..." on the button
empty-states | pass | 404 "No encontramos este pedido" + Cerrar; error + Reintentar
anti-slop / colour-palette / typography / spacing | pass | tokens only, one accent, 4/8 spacing (gap-2/3/5, p-3)
defaults | pass | name prefilled from received_by
motion / transitions / reduced-motion | n/a | no new motion
icon-buttons | n/a | no icon-only buttons added
page-patterns | pass | pattern 3 inside a slide-over

## Fixes applied
- The a11y scan race for Dark-pinned stories (stories.spec.ts).

## Unproven
- The real SidePanel at 768x1024 (the panel is connected and has no story): the footer is outside the scrolling body by construction (SidePanel's SheetFooter), so *Confirmar entrega* never scrolls away.
- agent-browser is not installed on this machine, so screenshots were taken with Playwright's chromium against the static Storybook.
```

## Log
### Round 1
- Implemented the spec: the back-end `received_by` field, `ApiError.currentStatus`, the production feature (keys, hooks, context, form, footer, summary, panel, index), tests, stories and docs.
- jsdom's `Blob` is lost when Node's `Request` serializes a jsdom `FormData`, and undici's `formData()` parser rejects jsdom's `File`. So test (d) checks the request's multipart `Content-Type` and spies on `FormData.prototype.append` for the four fields (`firma.png` as the signature name).
- `storybook:a11y` failed in the light run for four new Dark stories. Their pinned dark globals override the URL theme, and axe scanned mid-transition. I fixed the scan in `e2e-storybook/stories.spec.ts`, and the whole suite then passed (561).
- *Confirmar entrega* is disabled until there is a name and a signature, as the spec and docs/FRONTEND.md require, although the `forms` skill bans disabled submits. docs/FRONTEND.md takes precedence over the skills.
