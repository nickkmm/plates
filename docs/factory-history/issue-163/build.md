STATUS: READY

# Build: Finish the public declaration form and serve /declaracion from Next

## Summary
- The Next.js public form now has *Fotos*, *Firma* and *Confirmación*, Turnstile, the honeypot and the one-shot submission with upload progress, ending on "Recibimos tu declaración".
- `/declaracion` is served by Next (rewrite in `next.config.ts`, security headers, nginx route file); the Jinja route, its three templates and `pending-step.tsx` are gone.
- The legal text is `legal-text.json`, kept word-for-word equal to the PDF's copy by `tests/core/test_declaration_pdf.py`.
- Submission tests that only the Jinja tests made are ported to `tests/api/test_declaration_submission.py`; docs updated.
- Draft PR: https://github.com/nickkmm/plates/pull/268 (commits b0543d9, 2c702ee, d7fb54b).

## Design plan (frontend-design)
- **Direction:** a calm, utilitarian mobile form for a customer standing at the counter with a phone: one 640px column (Form page pattern), the existing tokens, type scale and step indicator of the first two steps; no new colors.
- **References (21st.dev, from the spec):** Identity Verification (one framed slot per document side, with a clear empty and done state), UploadThing Image Grid (thumbnail plus file size once ready), Signature Pad (bordered pad with a clear action, saved image afterwards), Multi Step Form (sticky bottom navigation, summary step with edit actions), File Upload Progress List (one progress bar with a percentage while sending). Structure taken, never their styling.
- **Photo slot:** dashed L1 frame with the label, two full-width buttons *Tomar foto* (capture) and *Elegir foto*; when ready, the preview, "Foto lista, N KB" and *Tomar otra*; the error sits under the slot.
- **Firma:** legal text in a readable block, the consent checkbox, then the pad; *Firmar de nuevo* swaps the saved image for the pad.
- **Confirmación:** sections Datos, Vehículos, Fotos, Firma each with *Corregir ...*; Turnstile block; *Enviar declaración* in the sticky bar, progress under it while sending.
- **Received:** a plain confirmation page with three short paragraphs, no number.

## Changes
- `frontend/src/features/declarations/`: new `photo-file.ts` (types, 5 MB, 1600px JPEG shrink), `attachments.ts` (in-memory store of photos, "Perdí mis placas", terms and signature, keyed by posted field names), `turnstile.ts`, `legal-text.json`, `api/form-token.ts` (3 s minimum age, renewal near 2 h), `api/submit-declaration.ts` (multipart body, XHR with progress), `context/attachments-context.tsx`, `context/submission-context.tsx` (single send, error routing, draft cleared on 201), `hooks/use-step-progress.ts`; components photo-slot, card-photos, photos-step, legal-text, terms-consent, signature-field, signature-image, signature-step, declarant-summary, card-summary, photos-summary, confirmation-step, turnstile-widget, honeypot, step-banner, send-progress, declaration-received, each with a story. Edited steps, schemas, server-errors, form context, wizard, screen, step navigation, saved-data notice, vehicles step (removing a card drops its photos), step heading (does not steal focus from an error target). Deleted `pending-step.tsx` and its story.
- `frontend/next.config.ts`: rewrite `/declaracion` to `/declaration` and three security headers on both. `src/lib/api/login-redirect.ts`: no login redirect from `/declaracion`.
- `frontend/test/`: new `declarations-submission.test.tsx`; `declarations-rules` and `declarations-form` updated. `frontend/e2e/declaration.spec.ts` extended; new `e2e/declaration-stack.spec.ts` (full stack).
- Back end: deleted `app/declarations/public_routes.py`, `app/web/templates/declaration.html`, `declaration_received.html`, `declaration_unavailable.html`; `app/web/app.py`, `csrf.py`, `app/declarations/*` docstrings and the now-unused `csrf_token` exclusion and `Refusal.messages`; `pdf.py` points at the JSON. New `deploy/nginx/routes/public-declaration.conf`.
- Tests: new `tests/public_declaration_fixtures.py` and `tests/api/test_declaration_submission.py`; deleted `tests/web/test_public_declaration.py` and `test_declaration_template.py`; updated `test_public_declaration_api.py`, `test_csrf.py`, `test_public_routes.py`, `test_nginx_conf.py`, `test_declaration_pdf.py`, `test_ingest_pdf.py`.
- Docs: `CLAUDE.md`, `README.md`, `frontend/README.md`, `deploy/nginx/routes/README.md`, `docs/FRONTEND.md`, `docs/WEB.md`, `docs/ARCHITECTURE.md`, `docs/DOMAINS.md`, `docs/MIGRATION_PLAN.md`, `docs/LOCAL_DEVELOPMENT.md`.

## Acceptance criteria
1. [x] Full stack: throwaway database `plates_e2e_69` (init.sql + migrations, a staff user), Flask on 5791 with `TURNSTILE_BYPASS=1` and no site key, Next production build on 5790, a local proxy on 5792 (`/api`, `/static` to Flask, the rest to Next). `E2E_BASE_URL=http://localhost:5792 E2E_USERNAME=... E2E_PASSWORD=... npx playwright test e2e/declaration-stack.spec.ts`: 1 passed (4.8 s) at 375px, two cards, every photo, a signature, "Recibimos tu declaración", then staff finds the row with both plates in `/declarations`. The database then held one `pending_review` declaration with its signature, plates KAZ404 and WWD54T and 2 used-plates photos (9 files stored).
2. [x] `e2e/declaration.spec.ts` on `next dev` (port 5790) opens `/declaracion`, checks the URL stays `/declaracion` and that a refused session does not go to `/login`: 30 passed.
3. [x] `curl -I http://localhost:5790/declaracion` on `next dev` and `next start`: 200 with `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`.
4. [x] `git ls-files` has none of the deleted files nor `pending-step.tsx`; the `git grep -nE "public_routes\.py|declaration(_received|_unavailable)?\.html" ...` of the spec exits 1 with no output.
5. [x] Gate quick including `tests/test_nginx_conf.py` (new `test_public_declaration_is_routed_to_next`), `tests/web/test_public_routes.py` (no `/declaracion` in the allowlist) and `tests/web/test_not_found.py`: pass.
6. [x] Appending a letter to "placas" in `legal-text.json`, then the same in `pdf.py`: `test_legal_text_matches_public_form` fails each time (1 failed, 19 passed), and passes again after restoring. Every string of the JSON (14) is found in the normalized text of `git show origin/main:app/web/templates/declaration.html`.
7. [x] E2e *Fotos*: *Siguiente* empty marks every slot and focuses the first; each slot has one input with `capture` and one without; a PDF is refused under its slot; a photo is replaced; "Perdí mis placas" removes the used-plates slot. Passed.
8. [x] Vitest (attachment store): photos on two cards, the last removed and another added: the new card's slots are empty and the first card's photos untouched; e2e: back to *Datos* and forward keeps every photo. Passed.
9. [x] E2e *Firma*: *Siguiente* without checkbox or signature shows both errors; the signature survives *Confirmación* and back. Passed.
10. [x] E2e *Confirmación*: both plates, photos, signature and total shown; a double click sends exactly one POST with each card under its own index, `signature` starting `data:image/png;base64,` and `website` empty. Passed.
11. [x] Vitest `usableFormToken`: no send with a token under 3 s old (fake timers), and a token past the limit is renewed first. Passed.
12. [x] E2e with stubbed answers: 400 photo error opens *Fotos* with the message under that photo and focus on it; 400 `invalid_form_token`, 400 `turnstile_failed`, 413 HTML, 429, 503 and an aborted request each show their message on *Confirmación*; every second try succeeds with nothing entered again. Passed.
13. [x] E2e with a fake Turnstile script: the widget renders with the site key, its response is posted as `cf-turnstile-response`, and it is reset after a failure; with `null` no request goes to `challenges.cloudflare.com`. Passed.
14. [x] Vitest and e2e: after a 201 `localStorage` has no `declaration.draft` and the page shows the received text without a number; on *Confirmación*, with every photo, the terms and the signature given, all of `localStorage` has no image data, `accept_terms`, `plates_lost` or photo key (`declaration.spec.ts`). The store holds them in memory only.
15. [x] `axe` (light and dark) on *Fotos*, *Firma*, *Confirmación* (empty and with errors) and the received page: no violations; `scrollWidth` equals the viewport at 375px. Passed.
16. [x] `npm run lint`, `typecheck`, `test -- --run`, `gen:api:check`, `build` pass; `git diff origin/main -- openapi.json` is empty (no API change).
17. [x] PR #268 body has the deleted-test list with new homes or reasons (req 29), the 6-point review checklist with how each was verified and the improvements with reasons (req 35).

## Validation
- `factory/bin/gate 069-finish-the-public-form --quick` on tests/core/test_declaration_pdf.py, tests/api/test_declaration_submission.py, tests/api/test_public_declaration_api.py, tests/web/test_csrf.py, tests/web/test_public_routes.py, tests/test_nginx_conf.py, tests/web/test_not_found.py, tests/web/test_ingest_pdf.py, tests/api/test_openapi.py: ruff pass, mypy pass, 213 passed.
- `npm run lint`: pass. `npm run typecheck`: pass. `npm run gen:api:check`: pass. `npm run build`: pass.
- `npm run test -- --run`: 576 of 577 passed in the full run; the one failure was `test/boundaries.test.ts` timing out at 5 s under load (it runs ESLint); rerun alone: 4 passed. Untouched by this change.
- `npx playwright test e2e/declaration.spec.ts` on `next dev`: 30 passed. `e2e/declaration-stack.spec.ts` on the full stack: 1 passed.

## UX audit
```text
# UX audit
Scope: /declaracion steps Fotos, Firma, Confirmación and the received page; components in src/features/declarations/components/
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no banned decoration (no gradients, glass, illustrations); tokens only.
2 pass: no modal added; the only dialog is the existing Borrar mis datos confirmation.
3 n/a: no inline rename.
4 pass: Borrar mis datos keeps its confirmation, which now names the photos and the signature; Borrar firma clears one drawing only and is undoable by drawing again.
5 pass: verb-first buttons (Tomar foto, Elegir foto, Firmar de nuevo, Enviar declaración, Corregir fotos, Reintentar verificación); errors say what to do, tú, no blame.
6 pass: step validation on Siguiente like the first two steps; an error clears as soon as its photo, checkbox or signature is given.
7 pass: no new motion besides the existing tokens; progress bar width only while sending; reduced motion honored by the shared tokens.
8 pass: Form page pattern, the same 640px column and sticky step navigation.
9 pass: scrollWidth 0 overflow at 375 in light and dark on all four screens; buttons at least 44px high.
10 pass: from screenshots, slots are framed (L1 dashed), labels at body size, summary sections framed, no unfinished areas.

## Visual
Screenshots (375 and 1280, light and dark): fotos-errors, fotos-filled, firma-errors, confirmacion, recibida (local scratchpad, Playwright; agent-browser is not installed).
60-30-10 estimate: neutral background, L1 cards and slots, primary only on Siguiente / Enviar declaración and focus.
Glyph / paint issues: none seen.

## Domain skills
anti-slop | pass | no decoration
colour-palette | pass | tokens; dark mode checked in screenshots and axe
defaults | pass | draft persistence unchanged; photos and signature memory-only, said in the notice
empty-states | n/a | no lists
errors | pass | every message with a next step; banners for page problems, field errors under slots
forms | pass | visible labels, one validation per step, Siguiente always enabled
icon-buttons | n/a | no icon-only buttons added
keyboard | pass | tab order follows the page; focus to first error or banner; visible focus rings
labels | pass | every input labelled; photo buttons carry the slot label
loaders | pass | inline "Preparando la foto"; progress bar while sending
motion / reduced-motion / transitions | pass | no new animation
page-patterns | pass | Form page
spacing | pass | 4/8 rhythm of the existing steps
surfaces | pass | everything inline on the step
typography | pass | existing scale; legal text at body size
verbs | pass | no OK/Submit
viewports | pass | 375 and 1280 screenshots, no overflow

## Fixes applied
None needed after the screenshots (contrast flagged by axe mid-transition was a test timing issue: the scan now waits for the theme transition).

## Unproven
Real camera capture on a phone (capture="environment" verified as an attribute only).
```

## Log
### Round 1
- Built the spec: steps *Fotos*, *Firma*, *Confirmación*, the submission, the received page, the `/declaracion` rewrite and headers, the nginx route; retired the Jinja form and moved its tests; updated the docs.
- The build was stopped once by an API rate limit; resumed from the uncommitted worktree and finished the round.
- Issues found while testing and fixed: a gestor test matched Spanish text inside escaped JSON (now asserts `fields`); the wizard test needed the submission provider; the token-renewal test needed fake timers including `Date`; in dev StrictMode the step heading stole focus from the first bad field (`focusTarget` in the progress hook, the heading skips focus then); axe caught contrast mid theme transition (scan waits 300 ms).
- `agent-browser` is not installed here, so pages were checked and screenshotted with Playwright scripts.
- The throwaway database `plates_e2e_69` could not be dropped (the drop script hung); it holds only test data and can be dropped with `DROP DATABASE plates_e2e_69`. All servers started for the round (5790, 5791, 5792) were stopped.
