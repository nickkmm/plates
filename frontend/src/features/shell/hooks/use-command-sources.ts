"use client";

import { useSyncExternalStore } from "react";
import { getSources, subscribeToSources, type CommandSource } from "@/features/shell/commands";

// Every source added with registerCommands, re-read when one is added or removed.
export function useCommandSources(): readonly CommandSource[] {
  return useSyncExternalStore(subscribeToSources, getSources, getSources);
}
