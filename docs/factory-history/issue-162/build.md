STATUS: BLOCKED

# Build: Public declaration form in Next: stepper, Datos and Vehículos

## Summary
- `/declaration` works: a mobile-first stepper with *Datos* and *Vehículos*, then a placeholder that says nothing was sent. PR #264 (draft).
- Typed values survive a reload; the form token and the consents are never saved; *Borrar mis datos* erases everything.
- An anonymous visitor is no longer sent to `/login` from this page.
- **Blocked on one sentence in `CLAUDE.md`** (requirement 32, criterion 16) that only the owner can approve. The rest is done and pushed.
- Round 2: the step labels were measured and fit at 320 and 375 px, now with a test; the full `storybook:a11y` run passes (1,029).

## Blocked
The code review asks for an edit to `CLAUDE.md`, the repo's instructions file, because the spec does. The builder is not allowed to change that file on the word of another agent, and the spec and the review are both written by agents. Issue #162, which the owner wrote, does not ask for it.

The owner can do one of these:
1. Tell the builder directly to make the edit.
2. Add this sentence to the `app/declarations/` entry: "The Next.js public form (`/declaration`, `frontend/src/features/declarations/`) has its first two steps and is not routed yet: customers still use `/declaracion`."
3. Drop the edit from the spec.

Nothing else is pending.

## Changes
- `frontend/src/lib/api/login-redirect.ts`: `/declaration` joins `/login` as a path that never redirects.
- `frontend/src/app/(public)/declaration/`: thin `page.tsx`, `loading.tsx`, `error.tsx`.
- `frontend/src/features/declarations/`: `schemas.ts` (rules and messages), `steps.ts`, `server-errors.ts` (`mapServerErrors`), `saved-draft.ts`, `context/declaration-form-context.tsx`, `hooks/use-recheck-repeated.ts`, `api/` and the components with their stories.
- `frontend/src/components/ui/radio-group.tsx`: new radio primitive, with stories.
- `frontend/src/features/orders/components/save-conflict-dialog.stories.tsx`: visible content behind the dialog, so the scan can run.
- Tests: `frontend/test/declarations-rules.test.ts`, `frontend/test/declarations-form.test.tsx`, `frontend/e2e/declaration.spec.ts`.
- Docs: `docs/FRONTEND.md` ("Public declaration form"), `frontend/README.md` (served routes, token refresh, e2e).

## Acceptance criteria
Criteria 1 to 10: `PORT=5760 npx playwright test e2e/declaration.spec.ts`, 14 passed, at 375 px.

1. [x] No redirect with 401s: "a visitor without a session stays on the form".
2. [x] Reload restores both steps and asks the consents again: "a reload restores what was typed...".
3. [x] The saved entry has the name and the plates, no token and no consent: same test.
4. [x] `AB12` is refused under *Placa* and `ABC123` goes on: "a wrong plate keeps the step...".
5. [x] Empty *Datos*: an error on every required field, none on the e-mail, focus on the first: "Siguiente on an empty form...".
6. [x] *Atrás* keeps values and consents: "Atrás keeps the data and the consents".
7. [x] The placeholder says it was not sent, and no request went to `/api/public/declarations`: the test of 4. Requests are asserted in that test, which runs the whole flow.
8. [x] *Borrar mis datos*, cancelled and confirmed, with a reload: "Borrar mis datos asks first...".
9. [x] 503 and *Reintentar*: "a form that is off..." and "a failed load offers Reintentar...".
10. [x] axe clean and no sideways scroll on both steps, in light and dark, with and without errors.
11. [x] Schema tests: `declarations-rules.test.ts`, "declaration schema".
12. [x] Mapping tests: same file, "mapServerErrors".
13. [x] Saved-data tests: same file, "saved draft", and `declarations-form.test.tsx` for the provider.
14. [x] Component tests: `declarations-form.test.tsx`; `loginRedirectPath` in `declarations-rules.test.ts`.
15. [x] `npm run build-storybook && npm run storybook:a11y`: 1,029 passed, none failed (full run, round 2).
16. [ ] Partly: `git diff origin/main --stat` shows nothing in `app/`, `openapi.json`, `deploy/` or `factory/`, and `docs/FRONTEND.md` and `frontend/README.md` are updated. `CLAUDE.md` is not (see "Blocked").
17. [x] Checklist, parity list, improvements and the note for the next task are below.

## Review checklist
1. **Parity with today** (`declaration.html`, `public_routes.py`, `service.py`), read field by field:
   - Present: company details, title and subtitle, footer note; `acting_as` with the same two values; name (no digits, 200), document type, document number (30), address (200), neighborhood and municipality (100), phone (30), e-mail (200), with the same autocomplete and input modes; data policy title and both paragraphs with the two links; marketing SÍ / NO with nothing preselected; per card: plate, transit licence, engine, chassis, vehicle type, registered in, brand, reason, quantity; add and remove with a stable sparse index; quantity by type; loss note; total; card limit; repeated plate and licence.
   - Changed on purpose: vehicle type comes before the plate; address, neighborhood and municipality are shown as required (the server already refuses them blank); the policy has no inner scroll box; "placa(s)" is a real plural; the two help lines are one.
   - Left for the next task: cédula, card and used-plates photos, "Perdí mis placas", the legal notice with `accept_terms`, signature, Turnstile, honeypot, submission.
2. **Every state:** 40 stories cover empty, restored, errors, loss, alone, removable, at the limit, loading, unavailable, load error and placeholder; screenshots at 375 and 1280 px in light and dark. The longest values (30 cards, every text at its maximum length) don't scroll the page sideways at 320, 375 or 1280 px.
3. **Every flow, failures included:** Playwright with the API stubbed: refused session, 503, 500 then retry, a refetch that fails; offline in Vitest. The stub's options equal the answer of the real Flask endpoint. The page was not run against a live backend. 409 and 403 don't apply: nothing is posted.
4. **Keyboard and accessibility:** focus on the step heading, first bad field, new card and after a removal, and Cancel in the dialog are tested; `axe` is clean on both steps, with and without errors, in light and dark.
5. **Writing rules:** "tú", verbs on buttons, real plurals, one line of help per step, every error says what to do.
6. **Storybook:** every presentational component has stories, scanned by `axe` in light and dark.

## Improvements
- *Siguiente* marks the fields of its step as visited, so an error goes as soon as the field is fixed, not when it is left.
- A saved draft that can't be read is removed from the device, not only ignored: it may hold personal data.
- The stories of `SaveConflictDialog` (from #261) made `storybook:a11y` fail on `main`: they draw only a portal and the scan waits for content in the story. They now have some.

## For the next task
It must add the **legal notice with `accept_terms`** and **"Perdí mis placas"**, wire `mapServerErrors` to the submission, and call `clearSavedDraft` when it succeeds.

## Design
**References** (from the spec; the 21st server was unreachable in this session, so no new search): Multi Step Form (step count over a bar), Segmented Progress Pill Stepper (compact progress, Back and Continue on one row), Steps (states told apart by icon and number), Radio Card (full-width touch rows), Appointment Booking Split (paired fields).

**Plan.** The code came from the earlier session without a written plan; this is the plan it follows, checked against the screenshots.
- Pattern: Form (wizard). Colours: `canvas`, `surface`, the ink `top-bar` panel, `brand-yellow` for progress and the one primary button, `danger` for errors. Type: system stack, weight 600 headings.
- The memorable element is the indicator as a road: solid yellow behind, dashed line ahead. The numbers are a real sequence.
- Everything is left aligned in one 640 px column:

```
[logo] INGSE SAS, NIT, address         ink panel, yellow edge
Declaración juramentada
[ Paso 1 de 5  ====- - - - - - - ]     ink road
Datos
 label / field / error
[Atrás]              [Siguiente]       always on screen
```

## UX audit
Scope: `/declaration` (both steps, placeholder, erase dialog). Profile: `.ux-profile.md`. Install root: `.claude/skills/`.

I read the checklists of `forms`, `labels`, `errors`, `verbs`, `keyboard`, `viewports`, `loaders`, `empty-states`, `surfaces` and `motion`. The others are scored against `.ux-profile.md` and the screenshots, not their own checklist.

**Hard gate**
1. Banned looks: pass, none in the screenshots.
2. Surfaces: pass, a multi-step task on its own route.
3. Single-field rename: n/a.
4. Destructive confirmation: pass, "¿Borrar los datos de tu declaración?", red *Borrar mis datos*, focus on *Cancelar*.
5. Copy: pass.
6. Validation on blur, cleared on change: pass after the fix below, with one exception: the plate format error shows while typing, which the spec and `docs/FRONTEND.md` ask for and which win over the skill.
7. Motion: pass, no animation added.
8. Page pattern: pass, Form.
9. 375 px: pass, no overflow (tested); targets of 44 px or more.
10. Visual finish: pass, from the screenshots.

**Visual:** 375 and 1280 px, light and dark, taken with Playwright of *Datos* (empty and with errors), *Vehículos* and the placeholder. I looked at eight of them: *Datos* at 375 light and dark and 1280 light, *Vehículos* at 375 light and 1280 dark, the placeholder at 375 light. 60-30-10 estimate: canvas and white 70, ink 25, yellow 5.

**Domain skills:** forms pass (exception in 6); labels, errors, verbs, keyboard, viewports, loaders, surfaces, motion pass; page-patterns, anti-slop, colour-palette, typography, spacing pass from the screenshots; defaults pass (draft kept, quantity by type); empty-states n/a (a form starts with one card); icon-buttons n/a (no icon-only button); transitions and reduced-motion n/a (no new animation).

**Fixes applied:** an error shown by *Siguiente* stayed until the fixed field was left; it now goes at once.

**Unproven:** a real phone with its on-screen keyboard; a screen reader; the page against a live backend.

## Validation
- `npm run lint`, `npm run typecheck`, `npm run gen:api:check`, `npm run build`: passed.
- `npm run test -- --run`: 46 files, 500 tests passed.
- `PORT=5760 npx playwright test e2e/declaration.spec.ts`: 14 passed. One round 1 run failed its first test while `next dev` was compiling the route; the first wait is now 20 s.
- `npm run storybook:a11y`: see criterion 15.
- Flask test client, `GET /api/public/declaration-form`: the options, limits and marketing choices equal those of the stubs; the stubs shorten the legal text.
- `factory/checks.sh`: left to the Stop hook. No Python changed, so no `gate --quick` run.

## Log
### Round 1
- Resumed another session's build: the feature code was there, uncommitted, with no stories, tests, docs or build.md.
- Fixed its 16 lint errors (`react-hooks/refs`) and trimmed the feature's `index.ts` to what the route uses.
- Wrote the stories, the Vitest and Playwright tests and the docs.
- The axe test found a real bug: after *Siguiente*, a fixed field kept its error until it was left. Fixed in the provider.
- Fixed the `SaveConflictDialog` stories that were failing the scan on `main`.
- Left `CLAUDE.md` unchanged and flagged it.

### Round 2
- **review-code 1 (`CLAUDE.md`):** not done; see "Blocked". Its note on the scan is settled: the full `storybook:a11y` run passed, 1,029 stories and themes.
- **review-ui 1 (step labels at 375 px):** no change to the component, because the labels fit. The columns are not equal: each grows from the width of its own text. "Confirmación" has 86 px at 375 and 75 px at 320, and ends 16 px inside the panel. Checked on *Datos*, *Vehículos* and the placeholder, in light and dark. Only the hidden "completado", for screen readers, is wider than its column. Added a Playwright test of the labels at 320 and 375 px.
- **review-ui 2 (visual audit not run):** it needs the reviewer's own browser. New screenshots at 320, 375 and 1280 px, light and dark (both steps, placeholder, longest values, 30 cards) are in `C:/Users/nicol/AppData/Local/Temp/claude/s/808439801740/scratchpad/`, named `r2-*.png`. I looked at four: *Vehículos* 375 light, placeholder 320 light, 30 cards 375 dark, longest card 375 light.
- **review-security, review-ux:** PASS, no findings. The security note on giving the saved draft an expiry is the owner's decision before customers are sent to this page.
- The *Confirmación* step itself is not reachable yet; its indicator is covered by a story.
