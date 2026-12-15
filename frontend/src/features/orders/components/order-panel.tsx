"use client";

import { PencilIcon } from "lucide-react";
import { SidePanel } from "@/components/side-panel";
import { Button } from "@/components/ui/button";
import { useOrder } from "@/features/orders/api/use-order";
import { OrderPanelBody } from "@/features/orders/components/order-panel-body";
import { ApiError } from "@/lib/api/errors";
import { usePermission } from "@/lib/auth";

type OrderPanelProps = { orderId: number; open: boolean; onClose: () => void };

// The read-only side panel of one order. Editing is the Flask edit page, a
// full page load, until the orders API can write.
export function OrderPanel({ orderId, open, onClose }: OrderPanelProps) {
  const order = useOrder(orderId);
  const canEdit = usePermission("records.view");
  const canViewProduction = usePermission("production.view");
  const canReviewDeclarations = usePermission("declarations.review");
  const data = order.data;

  return (
    <SidePanel
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={data ? `Pedido ${data.order_number}` : "Pedido"}
      footer={
        data &&
        canEdit && (
          <Button variant="ghost" asChild>
            <a href={`/records/${data.id}/edit`}>
              <PencilIcon aria-hidden="true" />
              Editar pedido
            </a>
          </Button>
        )
      }
    >
      <OrderPanelBody
        order={data}
        notFound={order.error instanceof ApiError && order.error.status === 404}
        error={order.error?.message ?? null}
        onRetry={() => void order.refetch()}
        onClose={onClose}
        canViewProduction={canViewProduction}
        canReviewDeclarations={canReviewDeclarations}
      />
    </SidePanel>
  );
}
