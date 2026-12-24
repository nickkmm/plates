import type { Tab } from "@/features/customer-pedidos/schemas";

export const customerPedidoKeys = {
  all: ["customer-pedidos"] as const,
  lists: () => [...customerPedidoKeys.all, "list"] as const,
  list: (tab: Tab) => [...customerPedidoKeys.lists(), tab] as const,
  detail: (id: number) => [...customerPedidoKeys.all, "detail", id] as const,
};
