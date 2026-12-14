VERDICT: CHANGES

## Summary
- The shared `SignaturePad` matches the spec: pointer-event drawing on a DPR-scaled canvas, stored strokes repainted on resize and theme change, a white-background PNG export in fixed dark ink, and token-only styling.
- Tests cover empty state, stroke and `onChange` edges, clear, PNG export and `disabled`. Stories cover Empty, Signed, Disabled, Dark and Narrow, and the docs list the component.
- One spec gap: a stroke already in progress keeps drawing after `disabled` turns on, which Requirement 10 forbids.
- Commits are two short English messages, and the diff touches only the five new files and `docs/FRONTEND.md`.

## Findings
1. frontend/src/components/signature-pad.tsx:125 `onPointerMove` does not check `disabled`, so a stroke started before the pad was disabled keeps adding points while the pointer is down (spec Requirement 10: "Pointer input draws nothing"). Fix: `if (disabled || !current.current || !event.isPrimary) return;`. The pointer-up handler still clears `current`.

## Notes
- frontend/src/components/signature-pad.tsx:60-61 The `try/catch` around `setPointerCapture` swallows an error. It is only needed for synthetic events (jsdom, the stories), and the comment says so. Acceptable as is.
- frontend/src/components/signature-pad.tsx:65 The variable `theme` in the effect holds the MutationObserver. A name such as `themeObserver` would read better.
- frontend/src/components/signature-pad.tsx is 168 lines, a little over the "about 150" guideline in `docs/FRONTEND.md`. The helpers are already split out, so this is fine to leave.
- frontend/src/components/signature-pad.tsx:125-129 `repaint` runs on every pointer move, resetting the canvas size and reading its rect each time. That is fine at pad sizes. It could repaint only the current stroke later if it ever shows up in a profile.
- frontend/test/signature-pad.test.tsx:116-125 The PNG test checks the white fill but not that the strokes are painted in `#141414`. A `strokeStyle` check would pin the export ink, which the spec names as a constant.
- The resize and theme repaints (`fitScale`, the MutationObserver) have no unit test. The spec's test list does not require one, so this is non-blocking.
