import { useQuery } from "@tanstack/react-query";
import { portalKeys } from "@/features/portal/api/portal-keys";
import type { PortalPedidoDetail } from "@/features/portal/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

export function useSentPedido(pedidoId: number) {
  return useQuery<PortalPedidoDetail, ApiError>({
    queryKey: portalKeys.sentPedido(pedidoId),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/portal/pedidos/{pedido_id}", { params: { path: { pedido_id: pedidoId } }, signal })),
    refetchOnWindowFocus: "always",
    retry: retryUnlessClientError,
  });
}
