"use client";

import { useEffect, useRef } from "react";

type Shortcuts = {
  /** A pending declaration is open, no save is running. */
  enabled: boolean;
  onApprove: () => void;
  onReject: () => void;
};

// Typing never triggers a shortcut, and neither does a key inside a dialog
// (the reject dialog, a photo zoom, the palette or the mobile menu) or in a
// dropdown (the Motivo select, the user menu), where letters jump to an option.
function ignored(event: KeyboardEvent): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.defaultPrevented) return true;
  const target = event.target;
  if (!(target instanceof Element)) return false;
  if (target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']")) return true;
  return target.closest("[role='dialog'], [role='alertdialog'], [role='listbox'], [role='menu'], [role='combobox']") !== null;
}

// A approves and R opens the reject dialog, on the open pending declaration.
export function useReviewShortcuts({ enabled, onApprove, onReject }: Shortcuts) {
  const handlers = useRef({ onApprove, onReject });
  useEffect(() => {
    handlers.current = { onApprove, onReject };
  });

  useEffect(() => {
    if (!enabled) return;
    function onKeyDown(event: KeyboardEvent) {
      if (ignored(event)) return;
      const key = event.key.toLowerCase();
      if (key !== "a" && key !== "r") return;
      event.preventDefault();
      if (key === "a") handlers.current.onApprove();
      else handlers.current.onReject();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
