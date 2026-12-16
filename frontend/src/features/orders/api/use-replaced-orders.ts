import { useQuery } from "@tanstack/react-query";
import { orderKeys } from "@/features/orders/api/order-keys";
import type { OrderSummary } from "@/features/orders/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// Every order under a number, with its plate count, asked again each time the
// replacement is about to be confirmed: what it deletes is never a cached guess.
export function useReplacedOrders(orderNumber: string) {
  return useQuery<OrderSummary[]>({
    queryKey: orderKeys.list({ order_number: orderNumber, purpose: "replace" }),
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/api/orders", { params: { query: { order_number: orderNumber, limit: "500" } }, signal }),
      ).items,
    retry: retryUnlessClientError,
    gcTime: 0,
    staleTime: 0,
  });
}
