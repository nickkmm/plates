import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toastSuccess } from "@/components/toast";
import { orderKeys } from "@/features/orders/api/order-keys";
import type { OrderUpdate } from "@/features/orders/order-edit-schema";
import type { Order } from "@/features/orders/schemas";
import { productionKeys } from "@/features/production";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

// PUT /api/orders/{id}: the whole edited order. The answer is the saved order,
// shown by the panel at once; the list and the production board refetch.
export function useUpdateOrder(id: number) {
  const queryClient = useQueryClient();
  return useMutation<Order, ApiError, OrderUpdate>({
    mutationFn: async (body) =>
      unwrap(await api.PUT("/api/orders/{order_id}", { params: { path: { order_id: id } }, body })),
    onSuccess: (order) => {
      queryClient.setQueryData(orderKeys.detail(id), order);
      void queryClient.invalidateQueries({ queryKey: orderKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: productionKeys.all });
      toastSuccess(`Pedido ${order.order_number} guardado`);
    },
  });
}
