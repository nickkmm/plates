"use client";

import { ProductionView } from "@/features/production/components/production-view";
import { StatusMessage } from "@/features/shell";
import { usePermission } from "@/lib/auth";

// The board is for production.view; production.manage and production.deliver
// add the steps they may make. The API enforces both again.
export function ProductionScreen() {
  const allowed = usePermission("production.view");
  if (!allowed) {
    return (
      <StatusMessage
        title="Sin permiso para esta pantalla"
        message="Tu usuario no puede ver el tablero de producción. Pide a un administrador que te dé acceso."
      />
    );
  }
  return <ProductionView />;
}
