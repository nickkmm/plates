"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

function isMac(): boolean {
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
}

// The palette's shortcut as shown to the user: "⌘ K" on macOS, "Ctrl K"
// elsewhere. Known only once mounted; the server renders "Ctrl K".
export function useShortcutKeys(): string[] {
  const mac = useSyncExternalStore(subscribe, isMac, () => false);
  return mac ? ["⌘", "K"] : ["Ctrl", "K"];
}
