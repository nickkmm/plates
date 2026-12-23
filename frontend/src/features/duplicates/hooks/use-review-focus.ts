import { useCallback, useEffect, useRef } from "react";

export type FocusTarget = { to: "row"; id: number | string } | { to: "pane" } | { to: "screen" };

// Where the keyboard focus goes after the open plate changes. It waits for
// the target to render, since below lg only the list or the pane is shown; a
// row hidden there hands the focus to the pane, so it is never lost. The
// toaster puts the focus back where it was when its Deshacer loses it, so a
// focus taken from the toast is taken a second time.
export function useReviewFocus() {
  const screenRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const target = useRef<FocusTarget | null>(null);

  useEffect(() => {
    const next = target.current;
    if (!next) return;
    const element =
      next.to === "row"
        ? document.querySelector<HTMLElement>(typeof next.id === "number" ? `[data-plate-id="${next.id}"]` : `[data-case-key="${next.id}"]`)
        : (next.to === "pane" ? paneRef : screenRef).current;
    if (!element) return;
    target.current = null;
    const options = { preventScroll: next.to !== "row" };
    element.focus(options);
    if (document.activeElement !== element) element.focus(options);
    if (document.activeElement !== element) paneRef.current?.focus({ preventScroll: true });
  });

  const focusNext = useCallback((next: FocusTarget | null) => {
    target.current = next;
  }, []);

  return { screenRef, paneRef, focusNext };
}
