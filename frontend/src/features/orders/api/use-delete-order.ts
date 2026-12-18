import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toastSuccess } from "@/components/toast";
import { orderKeys } from "@/features/orders/api/order-keys";
import type { Order } from "@/features/orders/schemas";
import { productionKeys } from "@/features/production";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

// DELETE /api/orders/{id}. A 404 means the order is already gone, which is
// what the user wanted. It can't be undone, so the toast offers no Deshacer.
export function useDeleteOrder() {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Order>({
    mutationFn: async (order) => {
      const result = await api.DELETE("/api/orders/{order_id}", { params: { path: { order_id: order.id } } });
      if (result.response.status !== 404) unwrap(result);
    },
    onSuccess: (_, order) => {
      queryClient.removeQueries({ queryKey: orderKeys.detail(order.id) });
      void queryClient.invalidateQueries({ queryKey: orderKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: productionKeys.all });
      toastSuccess(`Pedido ${order.order_number} eliminado`);
    },
  });
}
