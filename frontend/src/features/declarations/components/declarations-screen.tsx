"use client";

import type { ReactNode } from "react";
import { DeclarationsView } from "@/features/declarations/components/declarations-view";
import { usePermission } from "@/lib/auth";

// The review is for declarations.review; the API enforces it again. The
// route passes the shell's no-permission state, so this feature never
// imports the shell (the shell imports it for the sidebar count).
export function DeclarationsScreen({ noPermission }: { noPermission: ReactNode }) {
  const allowed = usePermission("declarations.review");
  return allowed ? <DeclarationsView /> : noPermission;
}
