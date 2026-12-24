// Query keys for the orders API (docs/FRONTEND.md, "Rules", 6). A list's
// key is the query GET /api/orders gets: the /orders screen's filters and the
// exact lookups of the point of sale, so saving an order refreshes both.
export const orderKeys = {
  all: ["orders"] as const,
  lists: () => [...orderKeys.all, "list"] as const,
  list: (filters: Readonly<Record<string, string>>) => [...orderKeys.lists(), filters] as const,
  details: () => [...orderKeys.all, "detail"] as const,
  detail: (id: number) => [...orderKeys.details(), id] as const,
  cities: () => [...orderKeys.all, "cities"] as const,
  companies: () => [...orderKeys.all, "companies"] as const,
  settings: () => [...orderKeys.all, "settings"] as const,
};
