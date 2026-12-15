import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { orderKeys } from "@/features/orders/api/order-keys";
import { type OrderFilters, type OrderSummary, orderQuery } from "@/features/orders/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/orders: the newest orders the filters keep, at most the API's
// default limit. The previous list stays on screen while the next one loads.
export function useOrders(filters: OrderFilters) {
  return useQuery<OrderSummary[]>({
    queryKey: orderKeys.list(filters),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/orders", { params: { query: orderQuery(filters) }, signal })).items,
    placeholderData: keepPreviousData,
    retry: retryUnlessClientError,
  });
}
