import type { OrderFilters } from "@/features/orders/schemas";

// Query keys for the orders screen (docs/FRONTEND.md, "Rules", 6).
export const orderKeys = {
  all: ["orders"] as const,
  lists: () => [...orderKeys.all, "list"] as const,
  list: (filters: OrderFilters) => [...orderKeys.lists(), filters] as const,
  details: () => [...orderKeys.all, "detail"] as const,
  detail: (id: number) => [...orderKeys.details(), id] as const,
};
