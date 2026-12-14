# Delivery panel and useDeliverOrder

> Issue #142: Build the delivery panel used by the board, the order panel and the point of sale

## Summary
- Spec for a new `frontend/src/features/production/` feature that exports `DeliveryPanel` (a side panel to sign and deliver one ready order) and `useDeliverOrder` (the multipart POST, the success toast and its *Deshacer*).
- The back end is done: `POST /api/production-orders/{id}/delivery` (#140), the undo event and `<SignaturePad>` (#141). The one API gap is `received_by` for the name prefill, so this adds it as a nullable read-only field on the order detail.
- `ApiError` gets the `current_status` of a `409`, so the panel can say what status the order is in now.
- It ships with Vitest tests (the enabled rule, the `409` banner and refetch, the prefill) and stories in light and dark. Mounting the panel on the board, the order panel or the point of sale is left to their own tasks.

## Context
**Back end (already on main)**
- `app/production/api.py`: `get_production_order` builds `ProductionOrderOut` in `_order_out` from `repository.get_production_order` (`app/production/repository.py`, dataclass `ProductionOrderRecord`; its SELECT doesn't read `production_orders.received_by` yet). `create_production_delivery` takes `multipart/form-data` with `received_by_name` (required, trimmed, at most 120), `received_by_document` (optional, at most 30), `signature` (PNG file) and `expected_status`. It answers `201` with the order detail, `400 invalid_fields` (`FieldErrorResponse`, one Spanish message per field), or `409 status_changed` (`StatusConflictResponse`: `{"error": {"code", "message", "current_status"}}`). `POST .../events` with `{"type": "undo", "expected_status": "delivered"}` voids the delivery. The full contract is in `docs/WEB.md`, "Production endpoints".
- `production_orders.received_by` (TEXT, nullable) exists in `init.sql` (renamed in `app/migrations/0003_rename_to_english.sql`). No migration is needed.
- Status values: `pending`, `in_progress`, `ready`, `delivered` (`app/production/repository.py`). Their Spanish labels are in `PRODUCTION_STATUS_LABELS`, `app/production/routes.py`: *Por realizar*, *En realización*, *Lista para entregar*, *Entregada*.
- API tests: `tests/api/test_production_api.py` (the detail tests are around `test_returns_the_header_every_plate_the_timeline_and_declarations`). The contract is `openapi.json`, checked by `tests/api/test_openapi.py`.

**Front end**
- There is no `features/production/` folder yet. Follow the customers feature: `features/customers/api/customer-keys.ts` (key factory), `use-customer.ts` (`useQuery` + `unwrap` + `retryUnlessClientError`), `use-update-customer.ts` (`useMutation<_, ApiError, _>`), `components/customer-panel.tsx` (a connected `SidePanel` with skeleton, error and retry states) and `index.ts`. A small feature context example is `features/pricing/context/price-editing-context.tsx`.
- Shared pieces to reuse: `components/side-panel.tsx` (`SidePanel`: `open`, `onOpenChange`, `title`, `description`, `footer`), `components/signature-pad.tsx` (`SignaturePad` with `onChange(isEmpty)`, `disabled` and a ref with `toPng()` / `clear()` / `isEmpty()`), `components/plate.tsx` (`<Plate>`), `components/form-field.tsx` (`FormField`, `describedByOf`), `components/form-banner.tsx` (`FormBanner`), `components/toast.ts` (`toastSuccess(message, { undo: { onUndo } })`, `toastError`), `components/skeleton-variants.tsx`, `components/empty-state.tsx`, and `components/ui/button` / `input`.
- API client: `lib/api/client.ts` (`api`, openapi-fetch, already sends `X-Requested-With`) and `lib/api/errors.ts`. `apiErrorFromBody` keeps `code`, `message` and `fields`, but drops `current_status` today. `lib/api/schema.d.ts` is generated.
- Tests live in `frontend/test/*.test.tsx` (Vitest, jsdom). `test/customers.test.tsx` shows the pattern: stub `fetch` per path, wrap in `QueryClientProvider` + `SessionProvider` + `<Toaster />`. `test/signature-pad.test.tsx` shows how a signature is drawn in jsdom.
- Stories: `.storybook/preview.ts` toggles themes with `withThemeByClassName`, and a story forces dark with `globals: { theme: "dark" }` (see `components/signature-pad.stories.tsx`). Presentational components are the ones in Storybook (`docs/FRONTEND.md`, "Rules", 3).
- Docs: `docs/FRONTEND.md` ("Rules", "Production (`/produccion` today)", "Writing the interface (UX copy)") and `docs/MIGRATION_PLAN.md` ("Delivery signature (new requirement)", and the phase 4 item 5 line that says "The delivery screens (signature pad, delivery panel) and the board screen remain").

**Design references (21st.dev, structure only, built with the project's tokens)**
1. Signature Pad by vamsiy78, https://21st.dev/@vamsiy78/components/signature-pad: a label above the box, one help line under it with the clear action on the same row. This is the row layout `SignaturePad` already has; keep it inside the panel.
2. Signature Pad (Liro UI) by uvain, https://21st.dev/@uvain/components/signature-pad: a signing surface with one primary confirm action ("Accept and sign") and a secondary cancel in a fixed footer. Reference for the *Confirmar entrega* / *Cancelar* footer.
3. Sheet with Scrollable Content (shadcnspace), https://21st.dev/@shadcnspace/components/sheet-02: a fixed header and footer around a scrolling body. Reference for a long panel on a short tablet screen in landscape.
4. Sheet by sopo, https://21st.dev/@sopo/components/sheet: an edit sheet whose action sits at the bottom of the panel. Reference for keeping the confirm button reachable with the thumb on a tablet.
5. Signature Pad by anubra266, https://21st.dev/@anubra266/components/signature-pad: a plain box with a dashed baseline and no tool clutter. Reference for keeping the pad free of colour or pen pickers.

## Requirements
**Surface and pattern**
1. The panel is not a page. Per the `surfaces` skill it is a **slide-over** (`SidePanel`). Inside it, the content follows **page pattern 3, Form**: a short header with the order, then the fields in one column, then a fixed footer with the primary action. No route, `loading.tsx` or `error.tsx` is added (no route changes).

**Back end: the prefill field**
2. `ProductionOrderOut` (`app/production/schemas.py`) gains `received_by: str | None`, read from `production_orders.received_by` (add it to `ProductionOrderRecord` and to the SELECT in `repository.get_production_order`, then pass it in `_order_out`). It is read-only, and no write path changes.
3. Add a test in `tests/api/test_production_api.py`: the detail answers `received_by` with the stored value, and `null` when the column is NULL.
4. Regenerate `openapi.json` (`python -m app.openapi_export`) and `frontend/src/lib/api/schema.d.ts` (`npm run gen:api`). Add `"received_by"` to the GET detail row in `docs/WEB.md`, "Production endpoints", described as the name typed at the point of sale for who will pick the order up (nullable).

**Shared error type**
5. `lib/api/errors.ts`: `ApiError` gains an optional readonly `currentStatus?: string`, set by `apiErrorFromBody` when `body.error.current_status` is a string (the `StatusConflictResponse` shape). Add a case for it in `test/api-errors.test.ts`, and check that bodies without the key leave it undefined.

**Feature `frontend/src/features/production/`**
6. `api/production-keys.ts`: `productionKeys` = `all: ["production"]`, `lists()`, `list(filters)`, `details()`, `detail(id)`, the same shape as `customerKeys`.
7. `api/use-production-order.ts`: `useProductionOrder(id)` wraps `GET /api/production-orders/{order_id}` like `useCustomer` (`unwrap`, `retryUnlessClientError`, `signal`).
8. `api/use-deliver-order.ts`: `useDeliverOrder()` is a `useMutation<ProductionOrder, ApiError, { order: ProductionOrder; name: string; document: string; signature: Blob }>`. It does the following:
   - It posts `multipart/form-data` to `/api/production-orders/{order_id}/delivery` through `api.POST`, with a `bodySerializer` that returns a `FormData` holding `received_by_name`, `received_by_document` (sent even when blank; the API reads blank as `null`), `signature` (the PNG `Blob`, file name `firma.png`) and `expected_status: "ready"`. The browser sets the `Content-Type` boundary, so the hook must not set that header by hand.
   - On success it writes the answered order into `productionKeys.detail(id)` and invalidates `productionKeys.all` and the `["orders"]` root key (see Assumptions). Then it shows `toastSuccess("Pedido <order_number> entregado", { undo: { onUndo } })`.
   - `onUndo` posts `{ type: "undo", expected_status: "delivered" }` to `/api/production-orders/{order_id}/events` and invalidates the same keys. If the undo fails, it calls `toastError(error.message)` (the API's Spanish message).
   - On `409`, `400` or any other error it invalidates `productionKeys.detail(id)` only for `409` (the refetch), and leaves the message to the panel (no error toast).
9. `schemas.ts`: the types the feature uses, taken from the generated schema (`ProductionOrder` = `ProductionOrderOut`, `ProductionPlate`). `PRODUCTION_STATUS_LABELS` holds the same Spanish labels as `app/production/routes.py`. `deliveryFormSchema` (Zod) checks `receivedByName`: trimmed, required, at most 120, with "Escribe el nombre de quien recibe." and the API's max-length message. It checks `receivedByDocument`: trimmed, optional, at most 30. The messages match the ones in `app/production/api.py`.
10. `components/delivery-form.tsx` (presentational, with stories). It takes the order (number, customer, plates), `defaultName`, `pending`, `banner` (string or null), `fieldErrors` (from the API's `fields`), `onSubmit({ name, document, signature })` and `formId`. It renders:
    - the order number and the customer, and every non-voided plate (`is_voided === false`) with `<Plate>` (`plate_type` as its type). A plate with no number shows its type as text.
    - *Nombre de quien recibe* (required, `autoComplete="off"`), prefilled with `defaultName`.
    - *Documento* (optional).
    - `<SignaturePad>` with label *Firma de quien recibe*, `clearLabel` *Borrar firma*, and the description "Firma con el dedo o el lápiz dentro del recuadro.".
    - `FormBanner` at the top when `banner` is set.
    - field errors under their field through `FormField`. The `signature` error shows under the pad.

    The form uses React Hook Form + `zodResolver(deliveryFormSchema)`. It keeps whether the pad has a signature in local state (from `onChange(isEmpty)`). On submit it calls `ref.toPng()` and passes the `Blob` up. Fields and the pad are disabled while `pending`.
11. `components/delivery-form-footer.tsx` (presentational): *Cancelar* (ghost) and *Confirmar entrega* (primary, `type="submit" form={formId}`). *Confirmar entrega* is disabled while the trimmed name is empty, while there is no signature, while `pending`, or when the order is not `ready`. While pending its label reads *Entregando...* and it carries `aria-busy`.
12. The name, the document and the signature state are shared by the form body and the footer, which sit in different `SidePanel` slots. Share them through a small feature context, `context/delivery-draft-context.tsx`, with no prop drilling. It exports `DeliveryDraftProvider` and `useDeliveryDraft()` (which throws outside the provider). The raw context is never exported, and the value is memoized. It holds client state only: `canConfirm` (a non-blank name and a signature) and the setters. It never holds the order (that stays in TanStack Query). A watched RHF value fed into this context is fine.
13. `components/delivery-panel.tsx` (connected): `DeliveryPanel({ orderId, open, onClose })`. It reads `useProductionOrder(orderId)`, uses `useDeliverOrder()` and renders `SidePanel` with the title "Entregar pedido <order_number>" and the customer as its description. While loading it shows `SkeletonBlock` (label "Cargando pedido"). On a load error it shows `EmptyState` with the error message and *Reintentar*; a `404` shows "No encontramos este pedido" with *Cerrar*. When the order is loaded:
    - `defaultName` is `order.received_by` (or empty).
    - A `409` from the mutation sets the banner "Este pedido ya no está listo para entregar. Estado actual: <label of error.currentStatus>." and the order is refetched.
    - When the loaded order's status is not `ready` (for example, after that refetch), the same banner shows from `order.status`, and *Confirmar entrega* stays disabled.
    - A `400 invalid_fields` maps `fields` to the field errors. Any other error shows its `message` in the banner (`ApiError` already holds a Spanish "try again" message for network and unexpected errors).
    - On success the panel calls `onClose()`.
    - Each component file stays under about 150 lines.
14. `index.ts` exports `DeliveryPanel`, `useDeliverOrder`, `useProductionOrder`, `productionKeys`, `PRODUCTION_STATUS_LABELS` and the types.
15. Copy follows `docs/FRONTEND.md`, "Writing the interface (UX copy)": tú, sentence case, no exclamation marks, no em dashes. Only design tokens; it works in light and dark. Every control is at least 44px tall, and *Confirmar entrega* is reachable in the footer without scrolling on a 768x1024 tablet.

**Tests and stories**
16. `frontend/test/delivery-panel.test.tsx` (fetch stubbed per path as in `test/customers.test.tsx`; stub `HTMLCanvasElement.prototype.toBlob` so `toPng()` resolves in jsdom) covers:
    - (a) *Confirmar entrega* is disabled with no name, disabled with a name and no signature, disabled with a signature and a blank (spaces only) name, and enabled with both.
    - (b) the name is prefilled from `received_by`.
    - (c) a `409` answer shows the Spanish banner with *Entregada* and triggers a second `GET` of the order.
    - (d) a `201` sends a multipart body with the four fields and shows the toast "Pedido <n.º> entregado" with *Deshacer*, and clicking *Deshacer* posts the undo event.
    - (e) a `400 invalid_fields` shows the message under *Nombre de quien recibe*.
17. `delivery-form.stories.tsx` (title `Features/Production/DeliveryForm`, wrapped with the footer and `DeliveryDraftProvider`, mocked data with `CARRO PARTICULAR`, `MOTO PÚBLICO` and `REMOLQUE` plates) has the stories `Empty`, `Filled` (prefilled name and a document), `Submitting` (`pending`), `Conflict` (the `409` banner, order no longer ready) and `FieldErrors`, each also as a `...Dark` story with `globals: { theme: "dark" }`. The stories pass the Storybook a11y check (`a11y: { test: "error" }` in the preview).

**Docs**
18. `docs/FRONTEND.md`, "Production (`/produccion` today)": add a short paragraph on `DeliveryPanel({ orderId, open, onClose })` and `useDeliverOrder` from `features/production`: what each does, the `409` banner and refetch, the toast with *Deshacer*, and that the board, the order panel and the point of sale mount it.
19. `docs/MIGRATION_PLAN.md`, phase 4 item 5: say the delivery panel is done in #142, so only the board screen (and the panel's wiring into the other screens) remains.
20. `docs/WEB.md`: the `received_by` field (requirement 4).

## Acceptance criteria
1. `GET /api/production-orders/{id}` answers `received_by`: `pytest tests/api/test_production_api.py -k received_by` passes (against the job's database), and `openapi.json` lists `received_by` in `ProductionOrderOut`. `pytest tests/api/test_openapi.py` and `cd frontend && npm run gen:api:check` pass.
2. `cd frontend && npx vitest run test/api-errors.test.ts` passes, with a case where a `409` body with `current_status: "delivered"` gives `error.currentStatus === "delivered"`.
3. `cd frontend && npx vitest run test/delivery-panel.test.tsx` passes and contains the five cases (a) to (e) of requirement 16.
4. `frontend/src/features/production/index.ts` exports `DeliveryPanel` and `useDeliverOrder` (check with `grep -n "DeliveryPanel\|useDeliverOrder" frontend/src/features/production/index.ts`). No file outside `features/production` imports from its subfolders, and `npm run lint` (boundaries) passes.
5. `frontend/src/features/production/context/delivery-draft-context.tsx` exports a Provider and a `useDeliveryDraft` hook that throws outside it, and doesn't export the raw context (`grep -n "export" ` on the file shows no `DeliveryDraftContext` export).
6. In Storybook (`cd frontend && npm run storybook`), `Features/Production/DeliveryForm` has Empty, Filled, Submitting, Conflict and FieldErrors stories, each in light and dark. Plates show as `<Plate>` in their type's colour, *Confirmar entrega* is disabled in Empty, and `npm run storybook:a11y` reports no violation for them.
7. No new hex colour or `style=` attribute in `frontend/src/features/production/`: `grep -rnE "#[0-9a-fA-F]{3,6}\b|style=" frontend/src/features/production --include=*.tsx` finds nothing outside the stories' mock data.
8. `docs/FRONTEND.md` mentions `DeliveryPanel` and `useDeliverOrder` in the Production section, `docs/MIGRATION_PLAN.md` says the delivery panel is done in #142, and `docs/WEB.md` lists `received_by` in the detail answer (`grep -n` for each).
9. The PR description lists the improvements made over the issue (or says there were none), each with its reason.

## Out of scope
- Mounting `DeliveryPanel` on the board, the order panel or the point of sale, and adding any *Entregar* button or route (their tasks).
- The *Entrega* view of a delivered order (who received it and the signature image) and *Entregado sin firma*.
- Any change to the delivery or events API rules, messages or permissions, and any migration (`received_by` already exists).
- Creating the orders feature or an `orderKeys` factory.
- Permission gating with `<Can>` inside the panel: whoever mounts it decides whether *Entregar* shows, and the API enforces it.
- Changes to `SignaturePad`, `SidePanel` or other shared components beyond the `ApiError.currentStatus` addition.
- Editing `factory/checks.sh` or `factory/config.json`.

## Assumptions
- **`received_by` goes on the API rather than being passed as a prop.** Intake prefers it, and it is a small read-only field, so every mounting screen gets the prefill for free.
- **The "order queries" are invalidated through the `["orders"]` root key.** There is no orders feature on the front end yet, and `docs/FRONTEND.md` rule 6 names `orderKeys`, so the future factory is expected to root at `["orders"]`.
- **The `409` status comes from `ApiError.currentStatus`,** a generic optional field on the shared error. `StatusConflictResponse` is a shared API shape, and parsing it once is simpler than re-reading the body in the hook.
- **The panel closes on success.** The toast carries *Deshacer*, and keeping a delivered order's form open would invite a second delivery.
- **The undo sends `expected_status: "delivered"` with no extra confirmation.** The issue asks for a one-click *Deshacer*, and the API answers `409` if the order moved meanwhile, which shows as an error toast.
- **The copy for the signature help line ("Firma con el dedo o el lápiz dentro del recuadro.") and the pending label (*Entregando...*) is new.** The issue didn't fix it; it follows the UX copy rules.
- **The banner reads "Este pedido ya no está listo para entregar. Estado actual: <label>."** It keeps the issue's sentence and adds the status label from `PRODUCTION_STATUS_LABELS`.
- **Only non-voided plates are shown.** Voided plates aren't handed over.
