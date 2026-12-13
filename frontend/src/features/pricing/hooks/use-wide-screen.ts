import { useSyncExternalStore } from "react";

// Tailwind's md breakpoint: below it the table keeps only the type and the price.
const QUERY = "(min-width: 48rem)";

function subscribe(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const list = window.matchMedia(QUERY);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

function isWide(): boolean {
  return typeof window.matchMedia !== "function" || window.matchMedia(QUERY).matches;
}

/** True from the md breakpoint up; the server renders the wide table. */
export function useWideScreen(): boolean {
  return useSyncExternalStore(subscribe, isWide, () => true);
}
