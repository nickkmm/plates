import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { productionKeys } from "@/features/production/api/production-keys";
import type { ProductionOrderFilters, ProductionOrderSummary } from "@/features/production/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

export const REFRESH_INTERVAL_MS = 30_000;

// GET /api/production-orders: every status, delivered ones from today only
// (the API's default). Refetched every 30 s and on window focus, so a board
// left open in the workshop is current; `background` keeps refreshing while
// the tab is hidden (the wall display).
export function useProductionOrders(filters: ProductionOrderFilters, { background = false } = {}) {
  return useQuery<ProductionOrderSummary[]>({
    queryKey: productionKeys.list(filters),
    queryFn: async ({ signal }) => {
      const query = {
        status: filters.status || undefined,
        customer: filters.customer || undefined,
        customer_id: filters.customer_id ? String(filters.customer_id) : undefined,
        delivery_from: filters.delivery_from || undefined,
        delivery_to: filters.delivery_to || undefined,
        q: filters.q || undefined,
      };
      return unwrap(await api.GET("/api/production-orders", { params: { query }, signal })).items;
    },
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_INTERVAL_MS,
    refetchIntervalInBackground: background,
    refetchOnWindowFocus: true,
    retry: retryUnlessClientError,
  });
}
