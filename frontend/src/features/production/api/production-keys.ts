import type { ProductionOrderFilters } from "@/features/production/schemas";

// Query keys for the production orders (docs/FRONTEND.md, "Rules", 6).
export const productionKeys = {
  all: ["production"] as const,
  lists: () => [...productionKeys.all, "list"] as const,
  list: (filters: ProductionOrderFilters) => [...productionKeys.lists(), filters] as const,
  details: () => [...productionKeys.all, "detail"] as const,
  detail: (id: number) => [...productionKeys.details(), id] as const,
};
