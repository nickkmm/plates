import { useQuery } from "@tanstack/react-query";
import { orderKeys } from "@/features/orders/api/order-keys";
import type { Order } from "@/features/orders/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/orders/{id}; a 404 is the panel's "not found" state.
export function useOrder(id: number) {
  return useQuery<Order>({
    queryKey: orderKeys.detail(id),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/orders/{order_id}", { params: { path: { order_id: id } }, signal })),
    retry: retryUnlessClientError,
  });
}
