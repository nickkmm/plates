"use client";

import { usePermission } from "@/lib/auth/use-permission";

// Renders its children only when the signed-in user holds the permission.
export function Can({ permission, children }: { permission: string; children: React.ReactNode }) {
  return usePermission(permission) ? children : null;
}
