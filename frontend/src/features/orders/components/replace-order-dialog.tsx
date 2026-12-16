"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useReplacedOrders } from "@/features/orders/api/use-replaced-orders";
import { useSaveActions, useSaveState } from "@/features/orders/context/order-save-context";
import { type OrderSummary, plateCountText } from "@/features/orders/schemas";
import { formatDate } from "@/lib/format";

/** Names every order the replacement deletes, with its plates. */
export function replacementText(orderNumber: string, orders: readonly OrderSummary[]): string {
  if (orders.length === 0) return `Ya no hay otro pedido ${orderNumber}. Se guarda este sin borrar nada.`;
  const names = orders.map(
    (order) =>
      `el pedido ${order.order_number} de ${order.customer} del ${formatDate(order.order_date)}, con ${plateCountText(order.plate_count)}`,
  );
  const verb = orders.length === 1 ? "Se borra" : "Se borran";
  return `${verb} para siempre ${names.join("; ")}. Este pedido queda en su lugar. No se puede deshacer.`;
}

function ReplaceOrderConfirm({ orderNumber }: { orderNumber: string }) {
  const { saving } = useSaveState();
  const { confirmReplace, cancel } = useSaveActions();
  const { data, error, isFetching, refetch } = useReplacedOrders(orderNumber);
  // Without the counts of this moment there is nothing to confirm.
  const orders = !isFetching && !error ? data : undefined;
  const failed = !isFetching && error;

  let description = "Contando las placas que se borran…";
  if (orders) description = replacementText(orderNumber, orders);
  else if (failed) description = `No pudimos contar las placas que se borran. ${error.message}`;

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && cancel()}
      title={`Reemplazar el pedido ${orderNumber}`}
      description={description}
      confirmLabel={failed ? "Reintentar" : "Reemplazar pedido"}
      onConfirm={() => (orders ? confirmReplace() : void refetch())}
      loading={saving || isFetching}
    />
  );
}

// "Reemplazar": deletes the orders under this number, so it says which ones
// and how many plates go with them, counted again when it opens.
export function ReplaceOrderDialog() {
  const { replacing } = useSaveState();
  return replacing === null ? null : <ReplaceOrderConfirm orderNumber={replacing} />;
}
