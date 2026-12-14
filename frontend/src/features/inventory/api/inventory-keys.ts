// Query keys for the inventory screen (docs/FRONTEND.md, "Rules", 6). One
// GET answers the stock, the categories and the newest Alistamientos.
export const inventoryKeys = {
  all: ["inventory"] as const,
  overview: () => [...inventoryKeys.all, "overview"] as const,
};
