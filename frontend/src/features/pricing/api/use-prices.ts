import { useQuery } from "@tanstack/react-query";
import { priceKeys } from "@/features/pricing/api/price-keys";
import type { PlateTypePrice } from "@/features/pricing/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/plate-type-prices: one row per plate type, in the API's order.
export function usePrices() {
  return useQuery<PlateTypePrice[]>({
    queryKey: priceKeys.list(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/plate-type-prices", { signal })).items,
    retry: retryUnlessClientError,
  });
}
