// Query keys for the orders API (docs/FRONTEND.md, "Rules", 6). The exact
// lookups of the point of sale are lists too, so saving an order refreshes them.
export const orderKeys = {
  all: ["orders"] as const,
  lists: () => [...orderKeys.all, "list"] as const,
  list: (filters: Readonly<Record<string, string>>) => [...orderKeys.lists(), filters] as const,
  details: () => [...orderKeys.all, "detail"] as const,
  detail: (id: number) => [...orderKeys.details(), id] as const,
  cities: () => [...orderKeys.all, "cities"] as const,
};
