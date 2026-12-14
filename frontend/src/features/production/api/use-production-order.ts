import { useQuery } from "@tanstack/react-query";
import { productionKeys } from "@/features/production/api/production-keys";
import type { ProductionOrder } from "@/features/production/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/production-orders/{id}; a 404 is the panel's "not found" state.
export function useProductionOrder(id: number) {
  return useQuery<ProductionOrder>({
    queryKey: productionKeys.detail(id),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/production-orders/{order_id}", { params: { path: { order_id: id } }, signal })),
    retry: retryUnlessClientError,
  });
}
