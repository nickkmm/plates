import { useQuery } from "@tanstack/react-query";
import { portalKeys } from "@/features/portal/api/portal-keys";
import type { PortalPedido } from "@/features/portal/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

export function useSentPedidos(plate: string) {
  return useQuery<PortalPedido[], ApiError>({
    queryKey: portalKeys.sentPedidoList(plate),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/portal/pedidos", { params: { query: plate ? { plate } : {} }, signal })).items,
    refetchOnWindowFocus: "always",
    retry: retryUnlessClientError,
  });
}
