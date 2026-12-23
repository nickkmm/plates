import { useMutation, useQueryClient } from "@tanstack/react-query";
import { portalKeys } from "@/features/portal/api/portal-keys";
import { isNotEditable, type PortalPedidoDetail } from "@/features/portal/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import type { PaymentMethod } from "@/lib/plate-values";

type ResubmitVariables = { storedMethod: string; paymentMethod: PaymentMethod };

export function useResubmitPedido(pedidoId: number) {
  const queryClient = useQueryClient();
  const params = { path: { pedido_id: pedidoId } };
  const store = (pedido: PortalPedidoDetail) => queryClient.setQueryData(portalKeys.sentPedido(pedidoId), pedido);

  return useMutation<PortalPedidoDetail, ApiError, ResubmitVariables>({
    mutationFn: async ({ storedMethod, paymentMethod }) => {
      if (paymentMethod !== storedMethod) {
        const body = { payment_method: paymentMethod };
        store(unwrap(await api.PATCH("/api/portal/pedidos/{pedido_id}", { params, body })));
      }
      return unwrap(await api.POST("/api/portal/pedidos/{pedido_id}/submit", { params }));
    },
    onSuccess: (pedido) => {
      store(pedido);
      void queryClient.invalidateQueries({ queryKey: portalKeys.sentPedidos() });
    },
    onError: (error) => {
      if (isNotEditable(error)) void queryClient.invalidateQueries({ queryKey: portalKeys.sentPedidos() });
    },
  });
}
