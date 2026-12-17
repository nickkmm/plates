"use client";

import { EmptyState } from "@/components/empty-state";
import { SidePanel } from "@/components/side-panel";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { Button } from "@/components/ui/button";
import { useProductionOrder } from "@/features/production/api/use-production-order";
import { DeclarationSection } from "@/features/production/components/declaration-section";
import { DetailSection } from "@/features/production/components/detail-list";
import { OrderDeliveryDetails } from "@/features/production/components/order-delivery-details";
import { OrderDetailActions } from "@/features/production/components/order-detail-actions";
import { OrderDetailSummary } from "@/features/production/components/order-detail-summary";
import { OrderPlatesTable } from "@/features/production/components/order-plates-table";
import { OrderTimeline } from "@/features/production/components/order-timeline";
import { canMoveBack, canMoveForward } from "@/features/production/steps";
import { ApiError } from "@/lib/api/errors";
import { usePermission, useSession } from "@/lib/auth";

type OrderDetailPanelProps = { orderId: number; open: boolean; onClose: () => void };

// One order over the board or the list (?order=<id>): its data, plates,
// history, linked declarations and delivery, and the steps the user may
// make. Read-only for production.view.
export function OrderDetailPanel({ orderId, open, onClose }: OrderDetailPanelProps) {
  const order = useProductionOrder(orderId);
  const { permissions } = useSession();
  const canDownloadPdf = usePermission("declarations.review");

  const data = order.data;
  const notFound = order.error instanceof ApiError && order.error.status === 404;
  const canForward = data ? canMoveForward(data.status, permissions) : false;
  const canBack = data ? canMoveBack(data.status, permissions) : false;

  let body;
  if (data) {
    body = (
      <div className="flex flex-col gap-6">
        <OrderDetailSummary order={data} />
        <DetailSection title="Placas">
          <OrderPlatesTable plates={data.plates} />
        </DetailSection>
        <DetailSection title="Historial">
          <OrderTimeline events={data.events} />
        </DetailSection>
        {data.declarations.map((declaration) => (
          <DeclarationSection key={declaration.id} declaration={declaration} canDownloadPdf={canDownloadPdf} />
        ))}
        {data.delivery && (
          <DetailSection title="Entrega">
            <OrderDeliveryDetails orderId={data.id} delivery={data.delivery} />
          </DetailSection>
        )}
      </div>
    );
  } else if (notFound) {
    body = (
      <EmptyState
        message="No encontramos este pedido"
        action={
          <Button variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
        }
      />
    );
  } else if (order.error) {
    body = (
      <EmptyState
        message={order.error.message}
        action={
          <Button variant="ghost" onClick={() => void order.refetch()}>
            Reintentar
          </Button>
        }
      />
    );
  } else {
    body = <SkeletonBlock label="Cargando pedido" />;
  }

  return (
    <SidePanel
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={data ? `Pedido ${data.order_number}` : "Pedido"}
      description={data?.customer}
      footer={
        data &&
        (canForward || canBack) && (
          <OrderDetailActions order={data} canForward={canForward} canBack={canBack} onClose={onClose} />
        )
      }
    >
      {body}
    </SidePanel>
  );
}
