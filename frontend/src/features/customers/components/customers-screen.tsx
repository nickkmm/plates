"use client";

import { CustomersView } from "@/features/customers/components/customers-view";
import { StatusMessage } from "@/features/shell";
import { usePermission } from "@/lib/auth";

// The screen is for customers.manage, as the Flask one was; the API enforces
// it again. The shell renders pages only once the session is known.
export function CustomersScreen() {
  const allowed = usePermission("customers.manage");
  if (!allowed) {
    return (
      <StatusMessage
        title="Sin permiso para esta pantalla"
        message="Tu usuario no puede ver los clientes. Pide a un administrador que te dé acceso."
      />
    );
  }
  return <CustomersView />;
}
