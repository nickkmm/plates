import { useMutation, useQueryClient } from "@tanstack/react-query";
import { portalKeys } from "@/features/portal/api/portal-keys";
import type { SentPedido } from "@/features/portal/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import type { PaymentMethod } from "@/lib/plate-values";

export function useSubmitPedido() {
  const queryClient = useQueryClient();
  return useMutation<SentPedido, ApiError, PaymentMethod>({
    mutationFn: async (paymentMethod) =>
      unwrap(await api.POST("/api/portal/pedidos/open/submit", { body: { payment_method: paymentMethod } })),
    onSuccess: () => {
      queryClient.setQueryData(portalKeys.openPedido(), { id: null, lines: [], updated_at: null });
      return queryClient.invalidateQueries({ queryKey: portalKeys.sentPedidos() });
    },
  });
}
