# Finish the public declaration form and serve /declaracion from Next

> Issue #163: Finish the public form: photos, signature, submit, and retire /declaracion in Jinja

## Summary
- Replaces the placeholder after *Vehículos* with the real *Fotos*, *Firma* and *Confirmación* steps, the submission and the received page.
- Switches `/declaracion` to Next with the URL unchanged, and deletes the Jinja form, its route and its web tests.
- Closes three traps found in the code: a fresh form token is refused for 3 seconds, a new card can reuse a removed card's index, and the legal text's PDF test reads the template being deleted.
- The API, the declaration rules, the legal text and the anti-spam checks do not change. The received page shows no number.
- Checks that only the old web tests cover move to the API tests before those files are deleted.

## Context

**Front end (`frontend/src/features/declarations/`)**
- `components/declaration-wizard.tsx` draws the steps of `steps.ts`. *Datos* and *Vehículos* are built; the other three show `components/pending-step.tsx`, whose only button is *Atrás*. `step-navigation.tsx` is the sticky *Atrás* / *Siguiente* bar; `step-heading.tsx` takes the focus on each step.
- `context/declaration-form-context.tsx` holds the React Hook Form form and the step (`next`, `back`, `eraseAll`, and `clearSavedDraft`, written for after a submission and not called yet). It is already near the 150-line limit.
- `schemas.ts` has the Zod rules and `emptyCard`. Each card has a stable `index` (the `<i>` of `card_<i>_*`), but `nextCardIndex` is the highest live index + 1: removing the last card and adding one **reuses the index**.
- `saved-draft.ts` keeps only the typed data in `localStorage` (`declaration.draft`) and strips every other key. `components/saved-data-notice.tsx` says so and offers *Borrar mis datos*.
- `server-errors.ts` (`mapServerErrors`) already sends photo, signature and terms errors to their step, but with `field: null`.
- `api/use-declaration-form-options.ts` loads the options, the Turnstile site key and `form_token`. `declaration-screen.tsx` shows `form-unavailable.tsx` on a 503 and `form-load-error.tsx` on other failures.
- Shared components to reuse: `src/components/signature-pad.tsx` (`toPng()`, `isEmpty()`, `clear()`; its strokes are lost when it unmounts), `photo-thumbnail.tsx` (thumbnail with zoom), `form-banner.tsx`, `plate.tsx`. `file-dropzone.tsx` shows the repo's progress bar style.
- `src/lib/api/errors.ts` has `apiErrorFromBody` and `networkError`. The generated client uses `fetch`, which reports no upload progress.
- `src/lib/api/login-redirect.ts`: `NO_REDIRECT_PATHS` lists `/login` and `/declaration` only.
- The route is `src/app/(public)/declaration/`. `next.config.ts` has `redirects` and no `rewrites` or `headers`.

**Back end (`app/declarations/`)**
- `public_api.py` (`/api/public`) and `public_routes.py` (`/declaracion`) both run `submission.py`. Order of checks: honeypot (`website`), form token, Turnstile, rate limit, then fields. The answer is always `201 {"received": true}`.
- `antispam.py`: a form token is refused **under 3 seconds** and over 2 hours after it was issued. It can be sent more than once.
- The limits are 40 MB per request (`MAX_REQUEST_BYTES` and nginx `client_max_body_size`), 5 MB per photo and 200 KB for the signature. `signature` is a PNG **data URL in a text field**, not a file.
- A 413 from nginx is HTML, so the client sees status 413 with code `unexpected_response`.
- `public_routes.py` sends `submission.RESPONSE_HEADERS` (including `X-Frame-Options: DENY`) on the HTML page. Next sends none of them.
- The legal text (sections 4 to 6) lives in `declaration.html` and, as a copy, in `pdf.py`. `tests/core/test_declaration_pdf.py` compares the two by reading the template.
- `app/web/app.py`: `_csrf_error` and `_not_found` link back to `/declaracion`.

**Tests that depend on the old page:** `tests/web/test_public_declaration.py`, whose builders and fixtures are imported by `tests/api/test_public_declaration_api.py` and `tests/web/test_csrf.py`; `tests/web/test_declaration_template.py`; and `tests/web/test_public_routes.py` (the allowlist).

**Design references (21st.dev, inspiration only)**
- [Identity Verification](https://21st.dev/@uploadcn/components/identity-verification): one row per required photo, named by side, with its state.
- [UploadThing Image Grid](https://21st.dev/@elements-/components/uploadthing-image-grid): filled and empty photo slots of the same size.
- [Signature Pad](https://21st.dev/@vamsiy78/components/signature-pad): the pad with its help line and clear action below.
- [Multi Step Form](https://21st.dev/@infiniterraetincelle/components/multi-step-form): step progress with one primary action at the bottom.
- [File Upload Progress List](https://21st.dev/@sean0205/components/c-progress-5): a thin progress bar with its value.

## Requirements

**General**
1. The page keeps the **Form** pattern (`page-patterns` no. 3): the existing 640px column, step indicator and sticky navigation. Follow `docs/FRONTEND.md` ("Rules", "Writing the interface", "Design workflow") and the issue's front-end rules. `pending-step.tsx` and its story are deleted.
2. Photos, the signature and the submission state live in a feature context, not in props passed down or in the saved draft. Photos, signature, `accept_terms` and "Perdí mis placas" are never written to the device.

**Fotos**
3. The step asks for "Cédula (frente)" and "Cédula (atrás)", and for each card, under its number and `<Plate>`, the front and back of the ownership card and the used plates. All are required.
4. Each card has the checkbox "Perdí mis placas". Ticking it removes that card's used-plates photo and its requirement; unticking asks for the photo again. The hint for that photo keeps today's meaning: show the plates to be handed in, or tick the box if they were lost.
5. Each empty slot offers two actions: take a photo (`capture="environment"`) and choose an existing one (no `capture`). Both inputs accept exactly `image/jpeg,image/png,image/webp`, so phones convert other formats. Choosing the same file again works.
6. A chosen photo is shrunk as today: longest side 1600 px, JPEG quality 0.82, keeping the original when the result isn't smaller or the shrinking fails. Then the file **that would be sent** is checked: JPEG, PNG or WebP, and at most 5 MB. A refused file leaves the slot's previous photo in place and shows the reason under the slot.
7. A filled slot shows a preview (reuse `PhotoThumbnail`) and an action to retake or replace it. Object URLs are revoked when a photo is replaced, removed or no longer needed.
8. Photos are keyed by the card's `index`. Removing a card deletes its photos and its "Perdí mis placas", so a new card that reuses the index starts empty. A photo still being prepared for a removed card or a replaced slot is discarded.
9. *Siguiente* stays enabled. It waits for photos still being prepared, marks every missing photo under its slot and focuses the first.
10. When the photos and the signature together would not fit in the 40 MB request (leave room for the text fields), the customer is told before uploading, with what to do: retake the heaviest photos or declare some cards separately.

**Firma**
11. The step shows sections 4, 5 and 6 of the legal text word for word, with their headings and numbering, then the checkbox "He leído y entiendo el aviso legal y acepto la declaración", then `SignaturePad` labelled as the declarant's signature that covers every card. Both the checkbox and the signature are required to continue.
12. The legal text lives in one JSON file in the feature folder, read by the component. `tests/core/test_declaration_pdf.py` compares it with the PDF's text in both directions, so changing either one alone fails. Update the comments in `pdf.py` and `service.py` that name `declaration.html`.
13. The signature survives moving between steps. Coming back to *Firma* shows the saved signature as an image with an action to sign again. `SignaturePad`'s public behaviour does not change.

**Confirmación and submission**
14. The step summarizes everything: the declarant's data and capacity, the data authorization and marketing answer, each card (`<Plate>`, type, reason, quantity and the other data typed), "Perdí mis placas" where ticked, the photo previews, the signature and the total of plates. Each section has an action that opens its step to correct it; *Siguiente* then validates each step on the way back.
15. With a site key, the step renders the Turnstile widget in Spanish. Its script loads only on this step. With `null`, neither the script nor the widget is loaded. An expired response is renewed, and a widget that fails to load says what to do. Pressing *Enviar declaración* without a response explains it and sends nothing.
16. The honeypot `website` is in the form on every step, hidden as today (off screen, `aria-hidden`, `tabindex="-1"`, `autocomplete="off"`), and its value is sent.
17. *Enviar declaración* posts `multipart/form-data` to `/api/public/declarations` with `X-Requested-With: XMLHttpRequest` and the field names of `PublicDeclarationCreate`: each card under its own `index`, the signature as a PNG data URL, `plates_lost` only when ticked (and then no used-plates photo). Use `XMLHttpRequest` to show real upload progress, and turn its failures into `ApiError` with the helpers in `errors.ts`.
18. While sending, the progress is visible and announced, and *Enviar*, *Atrás*, the correction actions and *Borrar mis datos* are disabled. A double tap sends one request. Nothing is retried automatically.
19. The form token is sent only when at least 3 seconds have passed since it was received (wait out the rest in the sending state), and it is renewed first when it is close to 2 hours old. This also covers a token just replaced by a background refetch.
20. Every failure keeps all data, photos and the signature:

| Answer | What the customer sees |
|---|---|
| 400 `invalid_fields` | The earliest step with an error opens, with each error under its field or photo and the first one focused. Errors of later steps show on reaching them; errors no field owns go in a banner. A refused signature is cleared so it can be drawn again. |
| 400 `invalid_form_token` | The API's message in a banner; a new token is loaded for the next try. |
| 400 `turnstile_failed` | The API's message in a banner; the widget is reset. |
| 413, from Flask or nginx | The photos are too heavy and what to do (one text, chosen by status). |
| 429, 503, 500 | The API's message in a banner on *Confirmación*. |
| No connection, or another answer | The existing messages of `errors.ts`. |

21. Turnstile responses work once, so the widget is reset after every failed attempt.
22. On `201` the saved draft is cleared, photos and signature are released, and the received page replaces the form: the heading "Recibimos tu declaración" (focused) and the same information as `declaration_received.html`, with the address, e-mail and fingerprint note either there or in the existing frame. It shows no number, status or alert, and there is no way back into the sent form.
23. The unavailable page keeps the information of `declaration_unavailable.html` (`FormUnavailable` already does).
24. *Borrar mis datos* also removes the photos, the signature, `accept_terms` and "Perdí mis placas", and its dialog says so. The notice on each step says the photos and the signature are not saved on the device.

**Switch to Next**
25. `next.config.ts` rewrites `/declaracion` to `/declaration`, so `next dev` behaves like production. `deploy/nginx/routes/public-declaration.conf` holds only `location = /declaracion { proxy_pass $front; }`, with a comment like its neighbours. The route folder stays `declaration` (English names).
26. `/declaracion` is added to `NO_REDIRECT_PATHS`.
27. `next.config.ts` sends `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: same-origin` on `/declaracion` and `/declaration`, as the old page did.
28. Delete `declaration.html`, `declaration_received.html`, `declaration_unavailable.html`, `public_routes.py`, its registration in `app/web/app.py`, `tests/web/test_public_declaration.py` and `tests/web/test_declaration_template.py`. Remove code only they used (the `/declaracion` branch of `_csrf_error`, the HTML-only helpers of `submission.py`) and correct the docstrings that describe two routes. `_not_found` keeps its link to `/declaracion`.

**Tests**
29. Move the shared builders and fixtures out of the deleted test file. Port to `tests/api/` every check on `submission.py` that only the deleted tests made, including field parsing (sparse order, stripping, bad quantities), file storage and cleanup, the raw copy without blobs, both marketing answers, ignored owner fields, a large signature, approving a real submission, and the photos reaching the staff API. The PR lists each deleted test with its new home or why it no longer applies.
30. Update `tests/web/test_csrf.py` and `tests/web/test_public_routes.py` (the allowlist loses `/declaracion`). Add to `tests/test_nginx_conf.py` a test for the new route file, like those of the other screens.
31. Vitest covers the new rules: photo check and shrinking fallback, index reuse, the error mapping, the request body, the token timing, the single send, and the 413 from nginx.
32. `e2e/declaration.spec.ts` (stubbed, 375px) covers the new steps, `/declaracion` and `axe` in light and dark. A new spec, gated like `login.spec.ts`, runs the real flow of criterion 1.
33. Every new component has a story with each of its states.

**Docs**
34. Update the parts that describe the old page or the unfinished form: `CLAUDE.md`, `README.md`, `frontend/README.md`, `deploy/nginx/routes/README.md`, and in `docs/` `FRONTEND.md`, `WEB.md`, `ARCHITECTURE.md`, `DOMAINS.md`, `MIGRATION_PLAN.md` and `LOCAL_DEVELOPMENT.md` where they mention it. The form contract now in `WEB.md` under "Public declaration form" stays, described for the API.
35. The PR description has the issue's "Review checklist" (6 points, each with how it was verified) and the list of improvements with reasons, or says there were none.

## Acceptance criteria
1. With the full stack, `TURNSTILE_BYPASS=1` and no site key, the new Playwright spec fills `/declaracion` in a mobile viewport with two cards, all photos and a signature, submits it, sees "Recibimos tu declaración", then signs in as staff and finds the declaration in `/declarations` with both plates. Run with `E2E_BASE_URL`, `E2E_USERNAME` and `E2E_PASSWORD`; `build.md` records the run.
2. On `next dev`, `declaration.spec.ts` opens `/declaracion`: it shows the form, the URL stays `/declaracion`, and a visitor whose session is refused is not sent to `/login`.
3. `curl -I` of `/declaracion` on the Next server answers 200 with the three headers of requirement 27.
4. `git ls-files` lists none of the files deleted by requirement 28 nor `pending-step.tsx`, and `git grep -nE "public_routes\.py|declaration(_received|_unavailable)?\.html" -- . ':!docs/factory-history' ':!ARCHITECTURE_AND_POS_PLAN.md'` finds nothing.
5. `pytest tests/test_nginx_conf.py tests/web/test_public_routes.py tests/web/test_not_found.py` passes, with the new route test, and the allowlist has no `/declaracion`.
6. Changing one word of the legal JSON, or of the legal text in `pdf.py`, makes `tests/core/test_declaration_pdf.py` fail. The JSON matches the legal block of `git show origin/main:app/web/templates/declaration.html`.
7. E2e, *Fotos*: *Siguiente* with nothing chosen marks every slot and focuses the first; each slot has one input with `capture` and one without; a PDF is refused under its slot; a photo can be replaced; "Perdí mis placas" removes that card's requirement.
8. Test: with photos on two cards, removing the last card and adding another leaves the new card's slots empty and the first card's photos untouched. Going back to *Datos* and forward again keeps every photo.
9. E2e, *Firma*: *Siguiente* without the checkbox or the signature shows an error on each. After going to *Confirmación* and back, the signature is still there.
10. E2e, *Confirmación*: the summary shows both plates, the photos, the signature and the total. A double click on *Enviar declaración* produces exactly one POST, whose body has each card under its own index, `signature` starting with `data:image/png;base64,`, and `website` empty.
11. Test: no request is sent with a token received less than 3 seconds before, and one older than the limit is renewed first.
12. E2e with stubbed answers: 400 with a photo error opens *Fotos* with the message under that photo; 400 `invalid_form_token`, 400 `turnstile_failed`, 413 as HTML, 429, 503 and an aborted request each show their message on *Confirmación*. In every case a second try succeeds without entering anything again.
13. Test: with a site key, the widget renders with that key and its response is sent as `cf-turnstile-response`; after a failed send it is reset. With `null`, no request goes to `challenges.cloudflare.com`.
14. After a `201`, `localStorage` has no `declaration.draft` and the page shows the received information without a number. At no point does `localStorage` contain photo, signature or terms data.
15. `axe` finds no violations in *Fotos*, *Firma*, *Confirmación* and the received page, empty and with errors, in light and dark, and none scrolls sideways at 375px.
16. In `frontend/`, `npm run lint`, `typecheck`, `test -- --run`, `gen:api:check` and `build` pass, and `git diff origin/main -- openapi.json` is empty.
17. The PR description contains what requirements 29 and 35 ask for.

## Out of scope
- A declaration number on the received page, or any change to the API's answers or to `openapi.json`.
- Saving photos or the signature on the device (IndexedDB or any other way).
- Changing the declaration rules, fields, legal text, server messages, limits or anti-spam checks.
- Redirecting `/declaracion` to another URL, or routing `/declaration` in nginx.
- The form for gestores, the customer portal and the staff review screen.
- Cropping, rotating or reading data from the photos.
- Editing `ARCHITECTURE_AND_POS_PLAN.md` (a historical plan), `docker-compose.yml`, the workflows or the migrations.

## Assumptions
- **The rewrite is in Next, not nginx:** the issue asks for a rewrite without saying where, and this way it also works and can be tested on `next dev`.
- **Accepted types are listed instead of `image/*`:** it matches today's form, and `image/*` would let in HEIC photos the server refuses.
- **429 and 503 on sending are banners, not pages:** a page would take the customer away from the photos and signature they need for the retry.
- **The unavailable page answers HTTP 200:** Next learns that the form is off from the API, which still answers 503.
- **Correction actions in the summary:** without them, fixing a field in *Datos* takes four taps on *Atrás*.
- **The legal text is a front-end JSON file:** serving it from the API would change the contract, which intake excludes.
- **The legal text keeps its numbers 4 to 6 and "la sección 3":** it must be word for word, and the PDF has those sections.
- **A reload loses the photos and the signature:** intake decided on memory only; the notice on each step tells the customer.
