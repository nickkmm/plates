"use client";

import type { ReactNode } from "react";
import { CustomerPedidosView } from "@/features/customer-pedidos/components/customer-pedidos-view";
import { usePermission } from "@/lib/auth";

export function CustomerPedidosScreen({ noPermission }: { noPermission: ReactNode }) {
  const allowed = usePermission("customer_pedidos.review");
  return allowed ? <CustomerPedidosView /> : noPermission;
}
