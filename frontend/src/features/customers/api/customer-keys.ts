import type { CustomerFilters } from "@/features/customers/schemas";

// Query keys for the customers screen (docs/FRONTEND.md, "Rules", 6). The
// ownership cards sit outside detail(id), so writing a saved customer into
// its detail never touches them.
export const customerKeys = {
  all: ["customers"] as const,
  lists: () => [...customerKeys.all, "list"] as const,
  list: (filters: CustomerFilters) => [...customerKeys.lists(), filters] as const,
  details: () => [...customerKeys.all, "detail"] as const,
  detail: (id: number) => [...customerKeys.details(), id] as const,
  ownershipCards: (id: number) => [...customerKeys.all, "ownership-cards", id] as const,
};
