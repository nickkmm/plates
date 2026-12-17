import type { DeclarationFilters } from "@/features/declarations/schemas";

// Query keys for the declarations (docs/FRONTEND.md, "Rules", 6).
export const declarationKeys = {
  all: ["declarations"] as const,
  lists: () => [...declarationKeys.all, "list"] as const,
  list: (filters: DeclarationFilters) => [...declarationKeys.lists(), filters] as const,
  details: () => [...declarationKeys.all, "detail"] as const,
  detail: (id: number) => [...declarationKeys.details(), id] as const,
  publicForm: () => [...declarationKeys.all, "public-form"] as const,
};