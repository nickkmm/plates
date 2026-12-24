import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toastSuccess } from "@/components/toast";
import { customerPedidoKeys } from "@/features/customer-pedidos/api/customer-pedido-keys";
import type { CustomerPedido } from "@/features/customer-pedidos/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

export function useReturnPedido(id: number) {
  const queryClient = useQueryClient();
  return useMutation<CustomerPedido, ApiError, string>({
    mutationFn: async (note) =>
      unwrap(
        await api.PATCH("/api/customer-pedidos/{pedido_id}", {
          params: { path: { pedido_id: id } },
          body: { status: "returned", return_note: note },
        }),
      ),
    onSuccess: (pedido) => {
      queryClient.setQueryData(customerPedidoKeys.detail(id), pedido);
      void queryClient.invalidateQueries({ queryKey: customerPedidoKeys.lists() });
      toastSuccess(`Pedido ${pedido.number} devuelto al cliente`);
    },
    onError: (error) => {
      if (error.status === 409 || error.status === 404) {
        void queryClient.invalidateQueries({ queryKey: customerPedidoKeys.all });
      }
    },
  });
}
