"use client";

import { useEffect } from "react";
import { useSetCommandPaletteOpen } from "@/features/shell/context/command-palette-context";

// Ctrl+K and Cmd+K toggle the palette from anywhere in the shell, instead of
// the browser's own shortcut (its search bar).
export function usePaletteShortcut() {
  const setOpen = useSetCommandPaletteOpen();

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
        return;
      }
      event.preventDefault();
      setOpen((open) => !open);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setOpen]);
}
