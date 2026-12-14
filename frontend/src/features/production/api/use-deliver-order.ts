import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { toastError, toastSuccess } from "@/components/toast";
import { productionKeys } from "@/features/production/api/production-keys";
import type { DeliverySubmission, ProductionOrder } from "@/features/production/schemas";
import { api } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";

type DeliverVariables = DeliverySubmission & { order: ProductionOrder };

// The orders feature's queries will root at ["orders"] (orderKeys); a
// delivery changes what they show too.
const ORDERS_ROOT_KEY = ["orders"] as const;

function refreshOrders(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: productionKeys.all });
  void queryClient.invalidateQueries({ queryKey: ORDERS_ROOT_KEY });
}

// The undo of a delivery: back to ready, which voids the delivery row.
async function undoDelivery(queryClient: QueryClient, orderId: number) {
  try {
    unwrap(
      await api.POST("/api/production-orders/{order_id}/events", {
        params: { path: { order_id: orderId } },
        body: { type: "undo", expected_status: "delivered" },
      }),
    );
  } catch (error) {
    toastError(error instanceof ApiError ? error.message : String(error));
  } finally {
    refreshOrders(queryClient);
  }
}

// POST /api/production-orders/{id}/delivery as multipart/form-data (the
// browser sets its boundary). The panel shows the errors; a 409 refetches
// the order so it shows the status it is in now.
export function useDeliverOrder() {
  const queryClient = useQueryClient();
  return useMutation<ProductionOrder, ApiError, DeliverVariables>({
    mutationFn: async ({ order, name, document, signature }) =>
      unwrap(
        await api.POST("/api/production-orders/{order_id}/delivery", {
          params: { path: { order_id: order.id } },
          body: { received_by_name: name, received_by_document: document, signature: "", expected_status: "ready" },
          bodySerializer: (body) => {
            const form = new FormData();
            form.append("received_by_name", body.received_by_name);
            // Sent even when blank: the API reads a blank document as null.
            form.append("received_by_document", body.received_by_document ?? "");
            form.append("signature", signature, "firma.png");
            form.append("expected_status", body.expected_status);
            return form;
          },
        }),
      ),
    onSuccess: (delivered, { order }) => {
      queryClient.setQueryData(productionKeys.detail(order.id), delivered);
      refreshOrders(queryClient);
      toastSuccess(`Pedido ${delivered.order_number} entregado`, {
        undo: { onUndo: () => void undoDelivery(queryClient, order.id) },
      });
    },
    onError: (error, { order }) => {
      if (error.status === 409) void queryClient.invalidateQueries({ queryKey: productionKeys.detail(order.id) });
    },
  });
}
