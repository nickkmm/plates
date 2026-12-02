"use client";

import { useCallback, useSyncExternalStore } from "react";

// Per browser, like the theme. Read after mount: the server and the first
// client render show the expanded sidebar, so hydration never mismatches.
export const SIDEBAR_COLLAPSED_KEY = "shell.sidebar-collapsed";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function read(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
  } catch {
    // Storage blocked (private mode, a policy): the sidebar stays expanded.
    return false;
  }
}

export function useSidebarCollapsed(): [boolean, (collapsed: boolean) => void] {
  const collapsed = useSyncExternalStore(subscribe, read, () => false);
  const setCollapsed = useCallback((next: boolean) => {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
    } catch {
      return;
    }
    for (const listener of listeners) listener();
  }, []);
  return [collapsed, setCollapsed];
}
