"use client";

import { OrdersView } from "@/features/orders/components/orders-view";
import { StatusMessage } from "@/features/shell";
import { usePermission } from "@/lib/auth";

// The screen is for records.view, as the Flask list was; the API enforces it
// again. The shell renders pages only once the session is known.
export function OrdersScreen() {
  const allowed = usePermission("records.view");
  if (!allowed) {
    return (
      <StatusMessage
        title="Sin permiso para esta pantalla"
        message="Tu usuario no puede ver los pedidos. Pide a un administrador que te dé acceso."
      />
    );
  }
  return <OrdersView />;
}
