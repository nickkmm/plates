// Query keys for the prices screen (docs/FRONTEND.md, "Rules", 6). The list
// is the fixed set of plate types, so it has no filters.
export const priceKeys = {
  all: ["plate-type-prices"] as const,
  list: () => [...priceKeys.all, "list"] as const,
};
