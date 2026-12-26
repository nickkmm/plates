import { type QueryClient, useQuery } from "@tanstack/react-query";
import { orderKeys } from "@/features/orders/api/order-keys";
import type { OrderSettings } from "@/features/orders/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

export function useOrderSettings() {
  return useQuery({
    queryKey: orderKeys.settings(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/orders/settings", { signal })),
    retry: retryUnlessClientError,
  });
}

export function useAssignsOrderNumber(): boolean {
  return useOrderSettings().data?.assigns_order_number ?? false;
}

export function assignsOrderNumber(queryClient: QueryClient): boolean {
  return queryClient.getQueryData<OrderSettings>(orderKeys.settings())?.assigns_order_number ?? false;
}
