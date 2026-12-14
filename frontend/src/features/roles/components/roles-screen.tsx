"use client";

import { RolesView } from "@/features/roles/components/roles-view";
import { StatusMessage } from "@/features/shell";
import { usePermission } from "@/lib/auth";

// The screen is for users.manage; the API enforces it again. The shell
// renders pages only once the session is known.
export function RolesScreen() {
  const allowed = usePermission("users.manage");
  if (!allowed) {
    return (
      <StatusMessage
        title="Sin permiso para esta pantalla"
        message="Tu usuario no puede ver los roles. Pide a un administrador que te dé acceso."
      />
    );
  }
  return <RolesView />;
}
