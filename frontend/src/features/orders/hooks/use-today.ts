import { useSyncExternalStore } from "react";
import { todayInBogota } from "@/lib/dates";

function subscribe(onChange: () => void) {
  window.addEventListener("focus", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.removeEventListener("focus", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/** Today in Bogota, read again when someone comes back to a screen left open overnight. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, todayInBogota, todayInBogota);
}
