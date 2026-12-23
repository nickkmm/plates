import { useQuery } from "@tanstack/react-query";
import { customerPedidoKeys } from "@/features/customer-pedidos/api/customer-pedido-keys";
import type { CustomerPedido } from "@/features/customer-pedidos/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

export function useCustomerPedido(id: number) {
  return useQuery<CustomerPedido>({
    queryKey: customerPedidoKeys.detail(id),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/customer-pedidos/{pedido_id}", { params: { path: { pedido_id: id } }, signal })),
    refetchOnWindowFocus: true,
    retry: retryUnlessClientError,
  });
}
