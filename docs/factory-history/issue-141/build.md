STATUS: READY

# Build: Shared SignaturePad component

## Summary
- Adds the presentational `<SignaturePad>` in `frontend/src/components/`: pointer-event drawing on a DPR-scaled canvas, smooth round-capped strokes, a `ref` handle with `toPng()` / `clear()` / `isEmpty()`.
- Resize keeps the drawing (strokes stored as points, repainted with one uniform scale); the on-screen ink follows the theme, the PNG is always `#141414` on white.
- Stories (Empty, Signed, Disabled, Dark, Narrow) pass axe in both themes; 7 Vitest tests with in-file canvas / toBlob / ResizeObserver stubs; no new dependency.
- Round 2: a stroke already in progress stops drawing as soon as the pad turns `disabled` (code review finding), with a test; the export test now pins the `#141414` ink. Draft PR #245.

## Design plan (frontend-design)
- **References (21st.dev, from the spec, inspiration only):** vamsiy78 Signature Pad (anatomy: label above, bordered pad with a faint baseline, help line under it with the clear action beside it), anubra266 (restraint: no toolbar, dashed signing line), uvain / Liro UI (smooth round-capped ink), sean0205 / reui (centered empty hint; not taken, it would need another business string).
- **Colour (tokens only):** pad `bg-card`, border `border-input`, signing line `border-border` dashed, ink `text-foreground` read from the canvas's computed colour, help line `text-muted-foreground`. The only hex values are the two export constants (image data, not UI colour).
- **Type:** system stack; label `text-sm font-medium`, help line `text-sm` muted, like FormField / FileDropzone.
- **Wireframe:**
```
Firma de quien recibe
+----------------------------------------+
|                                        |
|      ~~~ signature ~~~                 |
|   - - - - - - - - - - - - - - - - -    |   <- dashed signing line
|                                        |
+----------------------------------------+   h-52 (208px), full width, rounded-lg
Firma a mano en el recuadro ...  [Borrar firma]   (wraps under at 320-375px)
```
- **Alignment:** everything left-aligned to the pad's edge; the clear button right-aligned on the help row, wrapping below on narrow widths.
- **Memorable element:** the dashed signing line inside the pad, like the line on a paper delivery slip. Everything else is quiet: no toolbar, no icon, no shadow.
- **Review against generic defaults:** no eyebrow label, no gradient, no card shadow, no "->" on the button, no centered hero hint; the clear action is the existing ghost pill `Button` (border + 44px), not a new style.

## Changes
- `frontend/src/components/signature-pad.tsx` (new): the component. Pointer handlers (primary pointer only, down and move ignored while `disabled`, `preventDefault` and `setPointerCapture` on down), `repaint` that sizes the backing store to CSS size x `devicePixelRatio` and paints every stored stroke in the computed `foreground` colour, a `ResizeObserver` (skipped when missing) and a `MutationObserver` on the `<html>` class to repaint, empty-state tracking that calls `onChange` only on a change, `useImperativeHandle` with `toPng` (offscreen canvas, white fill, `#141414` ink, rejects with `Error` on a null blob), `clear` (works while disabled) and `isEmpty`. Layout: label span, `h-52` pad with the dashed baseline, help line + ghost `Button` (`h-11`, disabled while empty or disabled). Canvas: `role="img"`, `aria-labelledby` the label, `aria-describedby` the help line, `touch-none text-foreground`.
- `frontend/src/components/signature-strokes.ts` (new): `Stroke` / `Point` types, `LINE_WIDTH` (2.5 CSS px), `fitScale` (`min(new/drawn)` on both axes) and `paintStrokes` (quadratic curves through midpoints, round caps and joins, a dot for a single point).
- `frontend/src/components/signature-pad.stories.tsx` (new): `Components/SignaturePad` with Spanish sample props; `Empty`, `Signed` (play dispatches real pointer events), `Disabled` (signed, then locked on pointerup), `Dark` (`globals: { theme: "dark" }`), `Narrow` (320px decorator).
- `frontend/test/signature-pad.test.tsx` (new): 7 tests; stubs `getContext`, `toBlob` and `ResizeObserver` in the file.
- `docs/FRONTEND.md`: `SignaturePad` in the shared composites of the folder tree; a **SignaturePad** bullet under "Shared form components".

## Acceptance criteria
1. [x] Component exists and exports `SignaturePad` and `SignaturePadHandle`: `grep -nE "#[0-9a-fA-F]{3,6}|style=" frontend/src/components/signature-pad.tsx` -> only line 10 `EXPORT_BACKGROUND = "#ffffff"` and line 11 `EXPORT_INK = "#141414"`.
2. [x] No Spanish copy: `grep -n "Borrar\|Firma\|firma" signature-pad.tsx signature-strokes.ts` -> no output.
3. [x] `npx vitest run test/signature-pad.test.tsx` -> 7 passed: starts empty; stroke -> `onChange(false)` once, `isEmpty()` false; clear button and `clear()` -> `onChange(true)` (calls `[[false],[true],[false],[true]]`, a second `clear()` on an empty pad adds nothing); `toPng()` -> Blob `image/png` with fills `["#ffffff"]` and stroke ink `#141414`; null blob rejects with `Error`; `disabled` -> still empty, no `onChange`, clear button disabled; disabling mid-stroke keeps only the first point (export paints one dot, no `lineTo`).
4. [x] The test queries `getByRole("img", { name: "Firma de quien recibe" })` and `getByRole("button", { name: "Borrar firma" })` in `setup()`; every test passes through them.
5. [x] `npm run build-storybook` succeeded; `npm run storybook:a11y` (port 5580) -> 541 passed, including the 10 SignaturePad runs (5 stories x light/dark).
6. [x] By hand on the built Storybook (agent-browser, session `048-add-the-shared-signaturepad-builder`, plus a Playwright touch script):
   - mouse drag on `Empty` at 1280x800 drew the line, `scrollY` stayed 0;
   - touch emulation at 375px (`hasTouch`, CDP `Input.dispatchTouchEvent` drag on a page padded to 2000px tall): drew a smooth curve, `scrollY` 0, no horizontal overflow;
   - viewport 1280 -> 400 -> 1280: the drawing stayed, scaled down without distortion and back;
   - Tab focused *Borrar firma* (yellow focus ring visible), Enter cleared the pad and the button turned disabled;
   - adding the `dark` class to `<html>` repainted the strokes in the light ink, visible on the dark pad.
7. [x] At devicePixelRatio 1.5: canvas class `absolute inset-0 size-full touch-none text-foreground cursor-crosshair`, `width` attribute 765 = 510 CSS px x 1.5 (height 309 = 206 x 1.5); at 375px DPR 2: 682 = 341 x 2.
8. [x] `docs/FRONTEND.md` folder tree now ends "DateRangePicker, FileDropzone, SignaturePad"; **SignaturePad** bullet added after FileDropzone.
9. [x] `git diff origin/main -- frontend/package.json | wc -l` -> 0.

## UX audit
```text
# UX audit
Scope: frontend/src/components/signature-pad.tsx, signature-strokes.ts, signature-pad.stories.tsx (Components/SignaturePad)
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 banned anti-aesthetics: pass (no gradient, glass, shadow, icon, eyebrow; tokens only)
2 modal vs slide-over: n/a (no overlay)
3 single-field rename: n/a
4 destructive confirmation: pass - clearing a signature is cheap to redo (sign again) and the spec asks for a direct "Borrar firma"; no entity is deleted
5 copy verb-first, no blame: pass ("Borrar firma" passed by the screen; the component holds no copy)
6 validation on blur: n/a (no validation in the component; the screen gates on onChange)
7 motion: pass (no animation added)
8 page pattern: n/a - a component; it will sit in a Form (pattern 3) per the spec
9 375px overflow / hit targets: pass (scrollWidth <= width at 375; clear button 44px tall; pad 208px tall)
10 visual finish: pass (screenshots: bordered L1 pad on the page bg, label and help line at body size)

## Visual
Screenshots: scratchpad touch-375.png, touch-375-dark.png, disabled-375.png (375); signed-mouse.png, back-wide.png, focus.png (1280, DPR 1.5); resized-dark.png (400)
60-30-10 estimate: ~65 page bg / ~30 card pad + border / accent only in the focus ring
Glyph / paint issues: none; strokes sharp at DPR 1.5 and 2

## Domain skills
anti-slop | pass | no decoration; the dashed line is functional (where to sign)
colour-palette | pass | card pad with 1px border-input, no shadow, single accent (focus ring)
typography | pass | text-sm label / help line like FormField
spacing | pass | gap-2 stack, gap-x-4 row
viewports | pass | no overflow at 375/1280, help row wraps, 44px targets, works by touch without hover
labels | pass | visible label linked by aria-labelledby; description by aria-describedby
keyboard | pass | clear button reachable with Tab, visible ring, Enter clears; the canvas is an image, not a focus stop (drawing needs a pointer by nature). Note: after clearing, the button turns disabled and focus falls back to the body
verbs | pass | the label is the screen's ("Borrar firma", verb-first)
forms | n/a | no fields or validation in the component
errors | n/a | no error UI (toPng rejection goes to the screen)
loaders | n/a | nothing async on screen
empty-states | pass | empty pad shows the signing line; clear disabled
surfaces | n/a | no overlay
motion / transitions / reduced-motion | n/a | no motion
defaults | n/a | no defaults by design (spec)
icon-buttons | n/a | text button
page-patterns | n/a | component, not a page

## Fixes applied
None needed.

## Unproven
None; all visual rows scored from screenshots.
```

## Validation
- Round 2: `npx vitest run test/signature-pad.test.tsx`: 7 passed; `npx eslint` on the two changed files: passed; `npm run typecheck`: passed.
- Round 1: `npx vitest run test/signature-pad.test.tsx`: 6 passed.
- `npx vitest run` (whole front-end suite): 33 files, 266 tests passed.
- `npm run lint`: passed. `npm run typecheck`: passed.
- `npm run build-storybook`: passed. `npm run storybook:a11y` (STORYBOOK_PORT=5580): 541 passed.
- No Python changed, so no `gate --quick` pytest run was needed.

## Log
### Round 1
- Read the spec, the FileDropzone pattern, the Button primitive, the Storybook preview and the a11y spec; wrote the design plan.
- Built `signature-pad.tsx` and `signature-strokes.ts`, the stories and the tests; documented it in `docs/FRONTEND.md`.
- `setPointerCapture` is wrapped in try/catch: Chrome throws for a pointer id that is not active (the story's synthetic events), and the stroke should still draw.
- Verified every criterion in the built Storybook (mouse, touch at 375px, resize, theme, keyboard, DPR 1.5); ran the UX audit.
- `signature-pad.tsx` is 168 lines, a little over the "about 150" guide; the drawing helpers are already split out.
- Committed in two commits, pushed, opened draft PR #245.

### Round 2
- review-code (CHANGES), finding 1: `onPointerMove` did not check `disabled`, so a stroke started before the pad was disabled kept drawing. Fixed: the move handler returns when `disabled`; pointer-up still ends the stroke. Added the test "stops a stroke in progress when it becomes disabled" (rerenders with `disabled` between pointer down and move; the export paints a single dot and no line).
- review-code notes taken: the observers are now `themeObserver` / `resizeObserver`; the PNG test also checks the export ink `#141414`. Left as is: the `setPointerCapture` try/catch, the 168-line file, repainting every stroke on each move and the untested resize/theme repaint (all marked non-blocking).
- review-ui and review-ux: PASS. Their notes (no keyboard way to sign, `role="img"` on an input canvas, screenshots in the delivery panel PR) concern the screen that will use the pad, which is out of scope here; nothing changed.
- Committed "Stop a stroke in progress when SignaturePad is disabled" and pushed.
