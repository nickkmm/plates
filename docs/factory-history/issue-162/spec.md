# Public declaration form in Next: stepper, Datos and Vehículos

> Issue #162: Build the public declaration form in Next: stepper, data and vehicles

## Summary
- New public Next route `/declaration`: a mobile-first stepper whose first two steps, *Datos* and *Vehículos*, are built; after them the flow ends in a placeholder that says nothing was sent.
- Front-end work only: the options come from the existing `GET /api/public/declaration-form`. The API, the Jinja `/declaracion` and nginx do not change.
- Typed values survive a reload through `localStorage`; the form token and the consents are never saved, and the user can erase the saved data.
- One trap found while reading the code: today the app-wide `SessionProvider` would send an anonymous visitor of any Next page to `/login`. This page must be exempt.
- No "gestor" option (the server refuses it), as intake decided.

## Context

**Today's form (parity source).** `app/web/templates/declaration.html`, served by `app/declarations/public_routes.py`. Field rules are in `app/declarations/service.py` (`_validate_person`, `_validate_card`, `declaration_errors`) and plate formats in `app/shared/normalize.py` (`PLATE_PATTERNS`, `_PLATE_DESC`). The page script holds the card behaviour: quantity per vehicle type (`applyType`), total, loss note, add/remove and the sparse card index (`nextIndex` is the highest live index + 1).

**API.** `app/declarations/public_api.py`; contract in `docs/WEB.md`, "Public declaration endpoints", already in `frontend/src/lib/api/schema.d.ts` (`DeclarationFormOut`). The GET returns `form_token`, `turnstile_site_key`, `document_types`, `reasons`, `vehicle_types`, `max_plates_by_type`, `max_cards`, `data_policy` and `marketing`; it answers 503 `unavailable` when the form is off. Error `fields` keys are the posted names: `acting_as`, `declarant_<field>`, `card_<i>_<field>` (`<i>` is the index the browser sent, possibly sparse), `cards`, `accept_data_policy`, `marketing_consent`, plus photo, signature and terms keys.

**Front end to reuse** (under `frontend/src/`):
- `components/plate-input.tsx` (first real use; its `validate` prop shows the format error under the field and a valid value is drawn as `<Plate>`), `components/form-field.tsx`, `form-banner.tsx`, `confirm-dialog.tsx`, `skeleton-variants.tsx`, and `components/ui/` (`input`, `select`, `checkbox`, `button`, `label`). There is no radio primitive yet.
- Patterns: `features/inventory/` and `features/users/` (React Hook Form + Zod with the messages as constants in `schemas.ts`), `features/production/context/delivery-draft-context.tsx` (provider and hook), `features/shell/hooks/use-sidebar-collapsed.ts` (guarded `localStorage`), `lib/api/retry.ts`, `app/(auth)/login/` (a thin route outside the shell with `loading.tsx` and `error.tsx`).
- Tests: Vitest in `frontend/test/`; Playwright in `frontend/e2e/` with the API stubbed (`inventory.spec.ts`); stories are scanned by axe in `e2e-storybook/`.
- `frontend/AGENTS.md`: read the bundled Next docs before writing code.

**The login redirect trap.** `app/providers.tsx` mounts `SessionProvider` on every page. It calls `/api/auth/me`; on a 401 `lib/api/client.ts` tries `/api/auth/refresh` and, when refused, navigates to `loginRedirectPath(...)` (`lib/api/login-redirect.ts`), which is null only on `/login`.

**Design references (21st.dev, inspiration only; no code or packages).**
1. Multi Step Form, https://21st.dev/@infiniterraetincelle/components/multi-step-form: "Step 1 of 3" over a thin bar, then the step title and stacked fields.
2. Segmented Progress Pill Stepper, https://21st.dev/@shadcnspace/components/stepper-04: compact progress for a narrow screen, Back and Continue on one row.
3. Steps, https://21st.dev/@adit-firdaus/components/steps: done, current and pending states told apart by icon and number, not only colour.
4. Radio Card, https://21st.dev/@mahmoudilyan/components/radio-card: full-width touch rows for Propietario / Poseedor and Motivo.
5. Appointment Booking Split, https://21st.dev/@olewandowski1/components/booking-2: short vehicle form with paired fields and a radio list.

## Requirements

**Route and frame**
1. `src/app/(public)/declaration/` has a thin `page.tsx` (title "Declaración juramentada"), `loading.tsx` (skeleton) and `error.tsx` (message and *Reintentar*). The screen lives in `src/features/declarations/` with `api/` (key factory and options hook), `components/`, `context/`, `schemas.ts` and `index.ts`. No app shell and no permission check.
2. An anonymous visitor stays on `/declaration`: a refused session refresh never navigates it to `/login`. Other routes redirect exactly as today.
3. Page pattern: **Form (wizard)**. A centred column of about 640 px, labels above fields, and *Atrás* / *Siguiente* kept on screen at the bottom without covering the focused field or its error.
4. The header shows the INGSE logo and today's details: "INGSE SAS", NIT 900.773.756-0, "Fabricante autorizado de la Placa Única Nacional para Vehículos", the address, both phones and the e-mail; then the `h1` "Declaración juramentada" and "Solicitud de duplicado de placas por deterioro o pérdida". The footer keeps "La huella se toma en el mostrador si INGSE la requiere."

**Options**
5. The options come from `GET /api/public/declaration-form` through TanStack Query and are not copied into Context. Loading is a skeleton inside the page frame. A 503 `unavailable` shows the API's message with no form and no automatic retry. Any other failure, being offline included (TanStack Query pauses a query offline, which must not look like endless loading), shows the message and *Reintentar*.
6. A later refetch, successful or failed, never resets or hides a form that is already on screen.

**Stepper**
7. The progress indicator lists *Datos*, *Vehículos*, *Fotos*, *Firma* and *Confirmación*, with "Paso N de 5" and the current step exposed as `aria-current="step"`. It is not clickable.
8. *Siguiente* is always clickable. It validates the current step only: if invalid it stays, shows every error and focuses the first bad field; if valid it opens the next step, scrolls to the top and focuses its heading. *Atrás* (absent on *Datos*) never validates and keeps everything typed, consents included.
9. After *Vehículos* comes a placeholder, not a fake success: heading "Tu declaración no se ha enviado", the line "Las fotos, la firma y el envío todavía no están disponibles en esta página.", and *Atrás*. Nothing is posted.

**Datos**
10. Fields, with today's autocomplete, input modes and maximum lengths:

| Field | Rule |
|---|---|
| `acting_as`: "Propietario (tarjeta de propiedad)" / "Poseedor" | required, nothing preselected; values `PROPIETARIO` / `POSEEDOR` |
| Nombre completo | required, no digits, max 200 |
| Tipo de documento | required, from `document_types` |
| Número de documento | required, max 30 |
| Dirección de domicilio / Barrio / Municipio | required, max 200 / 100 / 100 |
| Teléfono | required, max 30 |
| Correo electrónico (opcional) | valid format when filled, max 200 |
| Data policy checkbox: "Autorizo el tratamiento de mis datos personales en los términos descritos" | must be ticked |
| Marketing: SÍ / NO + `marketing.statement` | required, nothing preselected; values `choice_yes` / `choice_no` |

11. One line of help says the form is for people declaring on their own behalf, and that the declarant is the holder of every ownership card declared.
12. The data-policy title and paragraphs are rendered exactly as the API returns them, in full; `paragraph_2_parts[1]` is a `mailto:` link and `[3]` an external link (new tab, `rel="noopener"`). The text is rendered as text, never as HTML.

**Vehículos**
13. One or more cards titled "Tarjeta de propiedad N" (N is the position). *Agregar tarjeta de propiedad* adds one and focuses its first field; at `max_cards` it is disabled with a visible reason. *Quitar* has an accessible name with the card number, is absent when only one card is left, and moves focus to a sensible place.
14. Each card keeps a stable index as today: a new card takes the highest live index + 1, and removing one does not renumber the others. The index is what `card_<i>_*` uses.
15. Card fields:

| Field | Rule |
|---|---|
| Tipo de vehículo | required, from `vehicle_types`; placed before the plate, whose format depends on it |
| Placa | required; `PlateInput` with `plateType`; format checked once a type is chosen |
| Licencia de tránsito No. | required, max 40 |
| No. Motor, No. Chasis (opcional) | max 40 |
| Matriculado en | required, max 100 |
| Marca (opcional) | max 100 |
| Motivo de la solicitud | required radio, from `reasons`: `DETERIORO` "Deterioro de las placas", `PÉRDIDA` "Pérdida o hurto de las placas" |
| Cantidad de placas | 1 to `max_plates_by_type[type]`; 1 or 2 while no type is chosen |

16. Choosing a type sets the quantity to 2 when its maximum is 2, otherwise to 1. A new card starts at 1. A restored quantity is kept, capped to the maximum.
17. `PÉRDIDA` shows "Si declaras pérdida, INGSE te entregará este documento en el mostrador para que lo autentiques en una notaría."; any other choice hides it.
18. "Total de placas a fabricar" shows the sum of the quantities and is announced politely when it changes.

**Validation**
19. `schemas.ts` holds the Zod schemas, plate patterns and messages, equal in effect to the server rules for these fields. Whitespace-only counts as blank. Messages say "tú" or are neutral, and say what to do (for example "Escribe tu nombre completo.", "Elige el tipo de vehículo."); the plate format message describes the expected format with an example, as `_PLATE_DESC` does.
20. A plate or transit licence repeated in another card is an error on the later card and names the first one ("Ya está en la tarjeta 1."). Comparison ignores case and surrounding spaces (all spaces for plates). Changing or removing either card re-evaluates it.
21. Fields validate on blur, then on every change, so an error clears once fixed (`PlateInput` format errors show as it does today). Each error sits under its field, linked with `aria-describedby` and `aria-invalid`; a field never shows two messages at once.
22. A pure function maps an API `fields` object and the live card indices, in order, to a list of step, form field (or none) and message. It covers the *Datos* keys; `card_<i>_<field>` resolved by index, not position; `cards` to the *Vehículos* step in general; cédula, card and used-plates photos to *Fotos*; `signature` and `accept_terms` to *Firma*. An unknown key, or an index with no live card, is returned as a general message, never dropped. The "Tarjeta N: " prefix is removed when the message is attached to a card field. It is exported for the submission task and not wired to any request.

**State and saved progress**
23. `DeclarationFormProvider` (`features/declarations/context/`) holds the form and the current step across steps. Its hooks throw outside the provider, the raw contexts are not exported, the values are memoized, and typing in one field does not re-render the whole screen.
24. Only `acting_as`, the declarant fields and the cards (with their index) are saved, as the user types, in `localStorage` under one key with a format version. **Never saved:** `form_token`, the Turnstile key or response, the data-policy and marketing choices, photos, signature. Nothing personal goes to the URL or the console.
25. After a reload the saved values are restored and the form opens on *Datos*, with both consents unanswered.
26. Saved data is parsed and checked before use. Invalid JSON, a wrong shape or another version is discarded and the form starts empty. A saved option no longer offered becomes blank, and cards over `max_cards` are dropped. If `localStorage` throws, the form still works without saving.
27. The provider exposes a clear function that removes the saved key, for the submission task. A later unrelated render must not write the data back.
28. Every step shows "Guardamos lo que escribes en este dispositivo." with *Borrar mis datos*. It asks with `ConfirmDialog` (saying what is lost), then removes the saved key, empties the form with its consents and returns to *Datos*.

**Quality and docs**
29. Front-end rules of `docs/FRONTEND.md` apply: tokens only, one component per file under about 150 lines, fetching or rendering but not both, touch targets of at least 44 px, no horizontal scroll at 375 px, light and dark.
30. Every new presentational component has stories for its states (the indicator at each step; a card empty, with errors, with `PÉRDIDA`, alone and removable; legal text; unavailable; load error; placeholder).
31. Vitest covers the schemas, the mapping, the saved-data parser and the provider. `e2e/declaration.spec.ts` runs on `next dev` with the options stubbed and `/api/auth/me` and `/api/auth/refresh` answering 401.
32. Docs: rewrite "Public declaration form" in `docs/FRONTEND.md` for the built steps (route, saved data and its exclusions, the login exemption, what is pending); update the served-routes intro and the token-refresh and e2e sections of `frontend/README.md`; add the new feature to the `app/declarations/` entry of `CLAUDE.md`.
33. `build.md` and the PR description carry the "Review checklist" (the six points, each with how it was verified, including the parity list against `declaration.html`), the improvements made with their reasons (or "none"), and a note that the next task must add the legal notice with `accept_terms` and "Perdí mis placas".

## Acceptance criteria

Criteria 1 to 10 are tests in `frontend/e2e/declaration.spec.ts` at a 375 px mobile viewport, run with `cd frontend && npx playwright test e2e/declaration.spec.ts`. 11 to 14 are Vitest, run with `npm run test -- --run`.

1. With `/api/auth/me` and `/api/auth/refresh` answering 401, `/declaration` shows the *Datos* step and the URL stays `/declaration`.
2. Filling *Datos* and two cards in *Vehículos*, then reloading, opens *Datos* with the declarant's values restored and both consents unanswered; answering them and pressing *Siguiente* shows both cards restored.
3. After 2, the `localStorage` entry contains the typed name and plates, and contains neither the stubbed form token nor any consent value.
4. With `CARRO PARTICULAR` and plate `AB12`, an error appears under *Placa* and *Siguiente* stays on *Vehículos*; with `ABC123` and the rest valid it advances to the placeholder.
5. *Siguiente* on an empty *Datos* shows an error under each required field, none under *Correo electrónico*, and focuses the first invalid control.
6. *Atrás* from *Vehículos* shows *Datos* with its values and consents intact.
7. The placeholder says the declaration was not sent, and no request to `/api/public/declarations` was made in the whole flow.
8. *Borrar mis datos*, once confirmed, empties the form and removes the `localStorage` entry; a reload stays empty. Cancelling keeps everything.
9. A 503 `unavailable` shows "El formulario no está disponible por ahora. Acércate al mostrador de INGSE." and no form; a failed request shows *Reintentar*, which loads the form once the stub answers 200.
10. axe reports no violations on *Datos* and *Vehículos*, in light and dark, and neither step scrolls sideways at 375 px.
11. Schema tests cover each required and optional field, a valid and an invalid plate for each of the six vehicle types, digits in the name, the quantity limit per type, and repeated plates and licences.
12. Mapping tests: with live cards 0 and 2, `card_2_plate_number` maps to the second card's plate in *Vehículos*; `declarant_phone` to *Datos*; `card_0_front` to *Fotos*; `accept_terms` to *Firma*; `card_9_plate_number` and an unknown key come back as general messages.
13. Saved-data tests: broken JSON, another version, a wrong shape, an unknown vehicle type and a throwing `localStorage` each leave a working form; the clear function removes the key.
14. Component tests: `CARRO PARTICULAR` sets the quantity to 2 and `MOTO PARTICULAR` to 1; the total follows; the loss note shows only for `PÉRDIDA`; a single card has no *Quitar*; *Agregar* is disabled at `max_cards`; `loginRedirectPath` is null for `/declaration` (or the equivalent for the chosen fix) and unchanged for `/production`.
15. `npm run build-storybook && npm run storybook:a11y` passes with the new stories.
16. `git diff origin/main --stat` shows no change in `app/`, `openapi.json`, `deploy/` or `factory/`, and the docs of requirement 32 are updated.
17. `build.md` has the six-point review checklist, the parity list, the improvements and the note for the next task (requirement 33).

## Out of scope
- A gestor option, or separate owner data per card.
- Cédula, card and used-plates photos, and "Perdí mis placas".
- The legal notice and `accept_terms`, the signature, the Turnstile widget, the honeypot and the submission, including wiring the mapping of requirement 22 to a request. The next task adds them.
- Routing `/declaracion` to Next, any nginx route file, or a link to the new page.
- Changes to the API, the legal text, the server messages or the Jinja form.
- Expiry or encryption of the saved data, server-side drafts, or a restructure of the app-wide providers beyond what requirement 2 needs.

## Assumptions
- **A reload opens on *Datos*.** The consents are asked again and live there, so resuming on *Vehículos* would skip them.
- **The current step is client state, not in the URL.** A shared or bookmarked step has no meaning without its data, and intake places the state in the provider. The browser's Back button therefore leaves the page; the typed values are kept.
- **Address, neighbourhood and municipality are marked required.** Today's HTML does not mark them, but the server refuses them blank.
- **The e-mail format is checked although the server does not.** Today's `type="email"` input already does it in the browser.
- **Vehicle type comes before the plate.** The plate format depends on it; today's order is the reverse.
- **"placa(s)" becomes a real plural** in interface text, per the writing rules. The API's legal text is untouched.
- **The data policy is shown in full, without today's inner scroll box.** `.ux-profile.md` bans nested scrollbars, and it is two paragraphs.
- **Saved data has no expiry.** Intake asked for a visible way to erase it, not a time limit; the owner may want one for the counter devices.
- **The session check still runs on this page.** Only its redirect is removed, the smallest safe fix.
