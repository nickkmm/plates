"use client";

import { UsersView } from "@/features/users/components/users-view";
import { StatusMessage } from "@/features/shell";
import { usePermission } from "@/lib/auth";

// The screen is for users.manage, as the Flask one was; the API enforces it
// again. The shell renders pages only once the session is known.
export function UsersScreen() {
  const allowed = usePermission("users.manage");
  if (!allowed) {
    return (
      <StatusMessage
        title="Sin permiso para esta pantalla"
        message="Tu usuario no puede ver los usuarios. Pide a un administrador que te dé acceso."
      />
    );
  }
  return <UsersView />;
}
