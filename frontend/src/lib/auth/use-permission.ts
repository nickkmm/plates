"use client";

import { useSession } from "@/lib/auth/session-provider";

// False while the session loads: hiding an action for a moment is safer than
// showing one the user can't use.
export function usePermission(code: string): boolean {
  const session = useSession();
  return session.status === "authenticated" && session.permissions.has(code);
}
