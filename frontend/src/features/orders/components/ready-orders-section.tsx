"use client";

import { useState } from "react";
import { useReadyOrders } from "@/features/orders/api/use-ready-orders";
import { ReadyOrderList } from "@/features/orders/components/ready-order-list";
import { useDraftCustomer } from "@/features/orders/context/order-draft-context";
import { DeliveryPanel } from "@/features/production";

// Listos para entregar: the stored customer's ready orders, delivered through
// the board's DeliveryPanel. Its own state only: it reads the customer and
// never changes the draft or saves the order.
export function ReadyOrdersSection() {
  const customer = useDraftCustomer();
  const customerId = customer.kind === "existing" ? customer.id : null;
  const ready = useReadyOrders(customerId);
  const [openOrderId, setOpenOrderId] = useState<number | null>(null);
  // The last opened order keeps the panel mounted while it closes, so the
  // focus goes back to its Entregar.
  const [panelOrderId, setPanelOrderId] = useState<number | null>(null);

  function deliver(orderId: number) {
    setOpenOrderId(orderId);
    setPanelOrderId(orderId);
  }

  if (customerId === null) return null;
  return (
    <>
      <ReadyOrderList
        orders={ready.data}
        loading={ready.isPending}
        error={ready.isError}
        onRetry={() => void ready.refetch()}
        onDeliver={deliver}
      />
      {panelOrderId !== null && (
        <DeliveryPanel orderId={panelOrderId} open={openOrderId !== null} onClose={() => setOpenOrderId(null)} />
      )}
    </>
  );
}
