"use client";

import { useEffect, useRef } from "react";

type Shortcuts = {
  /** A plate is open, not being edited, and no save is running. */
  enabled: boolean;
  onEdit: () => void;
  onResolve: () => void;
  onDelete: () => void;
};

const OPEN_OVERLAY = "[role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox']";

// Typing never triggers a shortcut, and neither does any key while a dialog,
// a menu or a dropdown is open.
function ignored(event: KeyboardEvent): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.repeat || event.defaultPrevented) return true;
  if (document.querySelector(OPEN_OVERLAY)) return true;
  const target = event.target;
  return (
    target instanceof Element &&
    target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='combobox']") !== null
  );
}

// E edits the open plate, N marks it as not a duplicate and Supr asks to
// delete it.
export function usePlateShortcuts({ enabled, onEdit, onResolve, onDelete }: Shortcuts) {
  const handlers = useRef({ onEdit, onResolve, onDelete });
  useEffect(() => {
    handlers.current = { onEdit, onResolve, onDelete };
  });

  useEffect(() => {
    if (!enabled) return;
    function onKeyDown(event: KeyboardEvent) {
      const { onEdit: edit, onResolve: resolve, onDelete: remove } = handlers.current;
      const run = { e: edit, n: resolve, delete: remove }[event.key.toLowerCase()];
      if (!run || ignored(event)) return;
      event.preventDefault();
      run();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
