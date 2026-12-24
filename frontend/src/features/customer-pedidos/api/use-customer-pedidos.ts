import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { customerPedidoKeys } from "@/features/customer-pedidos/api/customer-pedido-keys";
import { type CustomerPedidoList, DEFAULT_TAB, type Tab } from "@/features/customer-pedidos/schemas";
import { usePermission } from "@/lib/auth";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

export const REFRESH_INTERVAL_MS = 30_000;

function listQuery(tab: Tab) {
  return {
    queryKey: customerPedidoKeys.list(tab),
    queryFn: async ({ signal }: { signal: AbortSignal }): Promise<CustomerPedidoList> =>
      unwrap(await api.GET("/api/customer-pedidos", { params: { query: { status: tab } }, signal })),
    refetchInterval: REFRESH_INTERVAL_MS,
    refetchOnWindowFocus: true,
    retry: retryUnlessClientError,
  };
}

export function useCustomerPedidos(tab: Tab) {
  return useQuery<CustomerPedidoList>({ ...listQuery(tab), placeholderData: keepPreviousData });
}

export function useCustomerPedidosToAttend(enabled: boolean): number | undefined {
  const allowed = usePermission("customer_pedidos.review");
  return useQuery<CustomerPedidoList, Error, number>({
    ...listQuery(DEFAULT_TAB),
    enabled: enabled && allowed,
    select: (data) => data.counts.to_attend,
  }).data;
}
