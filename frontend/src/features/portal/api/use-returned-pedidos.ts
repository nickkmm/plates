import { useQuery } from "@tanstack/react-query";
import { portalKeys } from "@/features/portal/api/portal-keys";
import type { PortalPedido } from "@/features/portal/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

export function useReturnedPedidos() {
  return useQuery<PortalPedido[], ApiError>({
    queryKey: portalKeys.returnedPedidos(),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/portal/pedidos", { params: { query: { status: "returned" } }, signal })).items,
    retry: retryUnlessClientError,
  });
}
