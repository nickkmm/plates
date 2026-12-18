import { useQuery } from "@tanstack/react-query";
import { productionKeys, type ProductionOrderSummary } from "@/features/production";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/production-orders?status=ready&customer_id=: the stored customer's
// orders ready to deliver, oldest first. Keyed under productionKeys, so a
// delivery and its undo refetch it. No placeholder data: another customer's
// orders must never show while this one's load.
export function useReadyOrders(customerId: number | null) {
  return useQuery<ProductionOrderSummary[]>({
    queryKey: productionKeys.list({ status: "ready", customer_id: customerId ?? undefined }),
    queryFn: async ({ signal }) => {
      const query = { status: "ready", customer_id: String(customerId) };
      return unwrap(await api.GET("/api/production-orders", { params: { query }, signal })).items;
    },
    enabled: customerId !== null,
    retry: retryUnlessClientError,
  });
}
