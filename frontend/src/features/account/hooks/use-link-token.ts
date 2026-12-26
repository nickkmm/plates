import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

const readToken = () => window.location.hash.slice(1);
const unknownOnServer = () => null;

export function useLinkToken(): string | null {
  return useSyncExternalStore<string | null>(subscribe, readToken, unknownOnServer);
}
