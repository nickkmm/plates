# Shared SignaturePad component

> Issue #141: Add the shared SignaturePad component

## Summary
- Add one presentational `<SignaturePad>` in `frontend/src/components/`. It captures a finger, stylus or mouse signature and exports it as a PNG. The delivery panel (next task) will use it.
- It draws with pointer events on a canvas scaled by `devicePixelRatio`. The pad keeps the drawing when it is resized. The PNG always has a white background and dark ink, so a signature looks the same in both themes.
- It adds no new runtime dependency. The screens pass all the text (label, clear button, text alternative).
- It comes with stories (empty, signed, disabled, dark, narrow) and Vitest tests (empty detection, clear, PNG export). `docs/FRONTEND.md` lists it with the shared form components.

## Context
- **Plan.** `docs/FRONTEND.md`, "Production (`/produccion` today)", describes the delivery panel. It needs a signature box at least 200px high and full width, with pointer events, `touch-action: none`, high-density scaling and *Borrar firma*. One `<SignaturePad>` in `components/`, presentational and exporting a PNG, is shared by the board, the order panel and the point of sale. `docs/MIGRATION_PLAN.md`, "Delivery signature (new requirement)", explains why: the PNG is uploaded with the delivery (API from #140, already merged). This task builds only the component.
- **Layers.** `docs/FRONTEND.md`, "Rules": `components/` is presentational. It has no API calls and no domain words. Only tokens, no inline styles or one-off colors. One component per file, about 150 lines at most. `eslint-plugin-boundaries` enforces the import direction.
- **Closest existing pattern.** `frontend/src/components/file-dropzone.tsx` is a presentational form control. It is a `"use client"` component with `useId` ids, `cn` from `@/lib/utils`, token classes (`border-input`, `bg-card`, `focus-visible:ring-ring/50`, `disabled:opacity-50`) and strings as props. Its stories are in `frontend/src/components/file-dropzone.stories.tsx` (`title: "Components/FileDropzone"`, `satisfies Meta`, `play` functions that dispatch real events). Its tests are in `frontend/test/file-dropzone.test.tsx`. `frontend/src/components/ui/button.tsx` is the button primitive.
- **Tokens.** `frontend/src/styles/globals.css` is the only place in `src/` that holds color values. In dark mode the themeable tokens (`--foreground`, `--card`, `--input`) change. The brand and plate tokens (`--plate-ink: #141414`, `--brand-yellow`) do not.
- **Tests.** `frontend/vitest.config.mts` runs `test/**/*.test.{ts,tsx}` in jsdom with `frontend/test/setup.ts`. jsdom has no 2D canvas: `getContext` returns null and `toBlob` is not implemented. It also has no `ResizeObserver`.
- **Stories and a11y.** `frontend/.storybook/preview.ts` uses `withThemeByClassName` (light / dark class on `<html>`) and `a11y: { test: "error" }`. `frontend/e2e-storybook/stories.spec.ts` (`npm run storybook:a11y`, after `npm run build-storybook`) runs axe on every story in both themes. So every story must pass axe in light and dark mode.
- **React 19** (`package.json`): `ref` is a normal prop, so no `forwardRef` is needed. `useImperativeHandle` exposes the handle.
- **Design references (21st.dev, inspiration only; no code is taken):**
  1. Signature Pad by vamsiy78, https://21st.dev/@vamsiy78/components/signature-pad. Reference for the anatomy: visible label above, a bordered pad with a faint baseline, one help line under it, and the clear action next to the help line.
  2. Signature Pad by anubra266, https://21st.dev/@anubra266/components/signature-pad. Reference for restraint: a plain label ("Sign below"), a quiet filled pad and a dashed signing line, with no toolbar.
  3. Signature Pad by uvain (Liro UI), https://21st.dev/@uvain/components/signature-pad. Reference for stroke quality (smooth, round-capped ink) and for placing the clear action above the pad.
  4. Signature Pad by sean0205 (reui), https://21st.dev/@sean0205/components/signature-pad. Reference for an empty-state hint centered in the pad that goes away once drawing starts.

## Requirements
1. Add `frontend/src/components/signature-pad.tsx` (`"use client"`). It exports `SignaturePad` and the type `SignaturePadHandle = { toPng(): Promise<Blob>; clear(): void; isEmpty(): boolean }`. Pure drawing helpers (stroke smoothing, painting strokes on a 2D context, the fit-to-size scale) may go in a sibling `frontend/src/components/signature-strokes.ts` to keep each file under about 150 lines.
2. **Props:**
   - `label: string` (visible field label)
   - `clearLabel: string` (clear button text; screens will pass *Borrar firma*)
   - `description: string` (text alternative saying the box is for a handwritten signature)
   - `onChange?: (isEmpty: boolean) => void`
   - `disabled?: boolean`
   - `ref?: Ref<SignaturePadHandle>`
   - `id?` / `className?`

   `label`, `clearLabel` and `description` are required and have no defaults, so the component holds no business words.
3. **Layout.** The visible `label` sits above the pad. The pad is the full width of its container and at least 200px high (for example `h-52`). The `description` sits under the pad as one muted help line, and the clear button sits on the same row. Everything is styled with token classes only: `bg-card` pad, `border-input` border, rounded like FileDropzone, and a faint signing baseline drawn with a token color (for example `border-dashed border-border`). No `style=` attributes and no hex values in the component's classes.
4. **Drawing.**
   - The canvas uses pointer events (`pointerdown` / `pointermove` / `pointerup` / `pointercancel`). It takes finger, stylus and mouse alike, captures the pointer (`setPointerCapture`) and follows only the primary pointer.
   - The canvas has `touch-action: none` (Tailwind `touch-none`) and calls `preventDefault` on pointer down, so a stroke never scrolls or selects the page.
   - Strokes are smooth: quadratic curves through segment midpoints, round caps and joins, a line width of about 2 to 3 CSS px. A single tap draws a dot.
5. **Sharpness.** The canvas backing store is its CSS size times `window.devicePixelRatio`, and the context is scaled by the same factor, so lines are sharp on high-density screens.
6. **Resize keeps the drawing.** Decision: keep it, do not clear. Each stroke is stored as its list of points in CSS px, together with the pad size it was drawn at. When the pad's size changes (`ResizeObserver`), the canvas is resized and every stroke is repainted. The scale is the same on both axes (`min(newWidth / drawnWidth, newHeight / drawnHeight)`), so the signature is never distorted and stays inside the pad. `onChange` is not called on resize. If `ResizeObserver` is not available, the component skips the observer and does not crash.
7. **Theme on screen.** The on-screen ink is the `foreground` token, read from the canvas element's computed `color` (the canvas has `text-foreground`). When the theme class on `<html>` changes, the strokes are repainted in the new ink, so a signature drawn in one theme stays visible in the other.
8. **Empty state and `onChange`.**
   - The pad starts empty.
   - The first stroke, or a tap, makes it non-empty and calls `onChange(false)` once.
   - Clearing a non-empty pad (with the button or `clear()`) removes every stroke and calls `onChange(true)`.
   - `onChange` fires only when the empty state changes, not on every stroke. Clearing an empty pad calls nothing.
   - `isEmpty()` on the handle returns the current state.
9. **`toPng()`** resolves to a `Blob` of type `image/png`. The blob comes from an offscreen canvas at the pad's size times `devicePixelRatio`. That canvas is filled white, and the stored strokes are painted on it in a fixed dark ink, whatever the theme. The two export colors are named constants in the component's code, with a comment saying they are the stored image's colors, not UI colors: white and the `--plate-ink` value `#141414`. If `canvas.toBlob` yields null, `toPng()` rejects with an `Error`. On an empty pad, `toPng()` resolves a white PNG. The screen is expected to block confirming before it gets that far.
10. **`disabled`.** Pointer input draws nothing, the clear button is disabled (`disabled` attribute), and the pad shows the same disabled look as the other controls (`opacity-50`, `cursor-not-allowed`). The existing strokes stay visible. The imperative `clear()` still works, because the screen calls it on purpose.
11. **Accessibility.**
    - The canvas has `role="img"`, is named by the label (`aria-labelledby`) and described by `description` (`aria-describedby`).
    - The clear button is a real `<button type="button">` (the shadcn `Button`, for example `variant="outline"`). It is reachable with Tab, shows the focus ring and is at least 44px tall (`h-11`), like the other form controls.
    - The clear button is also disabled while the pad is empty, since there is nothing to clear.
    - Text and borders meet contrast in both themes.
12. **Stories.** Add `frontend/src/components/signature-pad.stories.tsx` (`title: "Components/SignaturePad"`) with Spanish sample props: `label: "Firma de quien recibe"`, `clearLabel: "Borrar firma"`, `description: "Firma a mano en el recuadro con el dedo, un lápiz o el mouse."`. Add these stories:
    - `Empty`
    - `Signed`: a `play` function dispatches pointer events that draw a stroke.
    - `Disabled`: signed, then disabled.
    - `Dark`: dark theme through story `globals: { theme: "dark" }`.
    - `Narrow`: a decorator that limits the width to 320px.

    Each story renders in both toolbar themes with no a11y-addon violations.
13. **Tests.** Add `frontend/test/signature-pad.test.tsx`. It stubs `HTMLCanvasElement.prototype.getContext` (a fake 2D context with `vi.fn()` methods), `HTMLCanvasElement.prototype.toBlob` (calls back with `new Blob([...], { type: "image/png" })`) and `ResizeObserver` inside the test file. Add no new dev dependency such as `canvas` or `jest-canvas-mock`. It covers:
    - The pad starts empty: `ref.isEmpty()` is true and `onChange` has not been called.
    - A simulated stroke (`pointerDown`, `pointerMove`, `pointerUp` on the canvas) makes it non-empty: `onChange` was called with `false` and `isEmpty()` is false.
    - The clear button and `ref.clear()` make it empty again (`onChange(true)`).
    - `toPng()` resolves a `Blob` whose `type` is `image/png`, and the export context was filled white (`fillStyle` is `#ffffff` / `white` before `fillRect`).
    - With `disabled`, a stroke leaves it empty and the clear button is disabled.
    - The canvas is found by role `img` and name `label`, and the clear button by role `button` and name `clearLabel`.
14. **Docs.** In `docs/FRONTEND.md`:
    - Add `SignaturePad` to the shared composites list in the "Folder structure" tree.
    - Add a **SignaturePad** bullet to "Shared form components": its props, the handle (`toPng` / `clear` / `isEmpty`), the export colors, what happens on resize and that the screens pass every string.
15. **PR description.** It lists the improvements made over the task and the docs, each with its reason, or says there were none (issue acceptance criterion 4).

## Acceptance criteria
1. `frontend/src/components/signature-pad.tsx` exists and exports `SignaturePad` and `SignaturePadHandle`. `grep -nE "#[0-9a-fA-F]{3,6}|style=" frontend/src/components/signature-pad.tsx` shows no hex in a class name and no `style=` attribute. The only hits are the two export color constants from Requirement 9.
2. The component holds no Spanish copy. Every visible string comes from props: `grep -n "Borrar\|Firma\|firma" frontend/src/components/signature-pad.tsx frontend/src/components/signature-strokes.ts` finds nothing.
3. `cd frontend && npx vitest run test/signature-pad.test.tsx` passes and covers:
   - empty on mount
   - not empty after a simulated stroke (`onChange(false)`)
   - `clear()` and the clear button reset it (`onChange(true)`)
   - `toPng()` resolves a blob with `type === "image/png"` drawn on a white fill
   - `disabled` blocks drawing and disables the clear button
4. In `frontend/test/signature-pad.test.tsx`, the canvas is queried with `getByRole("img", { name: <label> })` and the clear button with `getByRole("button", { name: <clearLabel> })`. Both queries pass.
5. `frontend/src/components/signature-pad.stories.tsx` has the stories `Empty`, `Signed`, `Disabled`, `Dark` and `Narrow`. `cd frontend && npm run build-storybook && npm run storybook:a11y` passes for every SignaturePad story in light and dark mode.
6. In Storybook (`npm run storybook`, Components/SignaturePad), check these by hand:
   - Dragging the mouse on the pad draws a smooth line, and the page does not scroll.
   - In the browser's touch emulation, a finger drag draws and does not scroll the page.
   - Resizing the window (or the `Narrow` story) keeps the drawing, scaled without distortion.
   - The clear button is reachable with Tab and clears the pad.
   - Switching the toolbar theme keeps the strokes visible.
7. The canvas element has the classes `touch-none` and `text-foreground`, and its `width` attribute equals its CSS width times `devicePixelRatio`. Check this in the DevTools of the `Signed` story at a zoom other than 100%.
8. `docs/FRONTEND.md` mentions `SignaturePad` in the "Folder structure" tree and has a **SignaturePad** bullet under "Shared form components".
9. `frontend/package.json` `dependencies` and `devDependencies` are unchanged: `git diff origin/main -- frontend/package.json` is empty.

## Out of scope
- The delivery panel, *Entregar* / *Confirmar entrega*, the name and document fields, and the upload to `POST /api/production-orders/{id}/delivery`.
- Any change to the API, `openapi.json`, the schema, migrations or back-end docs.
- Using the component on any screen or route, or adding it to a feature.
- Undo / redo of strokes, ink colors, pen width options, a "type your signature" mode, SVG export, or saving a signature for reuse.
- A signature library (`signature_pad`, `react-signature-canvas`) or a canvas test dependency (`canvas`, `jest-canvas-mock`).
- Changing `frontend/test/setup.ts` for every test. The canvas and `ResizeObserver` stubs live in the new test file.
- Editing `factory/checks.sh` or `factory/config.json`.

## Assumptions
- **Resize keeps the drawing** by repainting the stored strokes with one scale on both axes. Intake asked the spec to pick one option. Keeping the drawing avoids losing a signature when a tablet rotates, and the stored points make it cheap.
- **`label`, `clearLabel` and `description` are required, with no defaults.** The issue says the screens pass the labels. Other shared components have generic defaults, but here every default would be a business phrase.
- **The imperative `clear()` works while `disabled`; only the button and drawing are blocked.** The screen may reset the pad, for example after a failed submit, while the pad is locked.
- **`toPng()` on an empty pad resolves a white PNG and does not reject.** The screen already gates confirming on `onChange`, so an extra error path adds nothing.
- **The export ink is `#141414`** (the `--plate-ink` / `--ink-900` light value) **on white, as code constants.** CSS tokens change with the theme, and the stored image must not. A canvas drawing color is image data, not a UI color.
- **The clear button is also disabled while the pad is empty.** Clearing nothing is a dead action, and the disabled state shows the pad is blank.
- **The `handle` adds `isEmpty()`** beyond the issue's `toPng` / `clear`. A screen restoring state can read it without tracking `onChange` itself. It costs one line.
- **Page pattern: none.** This is a component, not a page. It will sit inside a **Form** (pattern 3): the delivery panel opened from the board, the order panel and the point of sale.
