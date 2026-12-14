import { useQuery } from "@tanstack/react-query";
import { inventoryKeys } from "@/features/inventory/api/inventory-keys";
import type { Inventory } from "@/features/inventory/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/inventory: the stock of each material, the ORNAMENTAL plates made,
// the categories and the newest Alistamientos.
export function useInventory() {
  return useQuery<Inventory>({
    queryKey: inventoryKeys.overview(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/inventory", { signal })),
    retry: retryUnlessClientError,
  });
}
