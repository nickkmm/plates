import { useQuery } from "@tanstack/react-query";
import { portalKeys } from "@/features/portal/api/portal-keys";
import type { OpenPedido } from "@/features/portal/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

export function useOpenPedido() {
  return useQuery<OpenPedido, ApiError>({
    queryKey: portalKeys.openPedido(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/portal/pedidos/open", { signal })),
    retry: retryUnlessClientError,
  });
}
