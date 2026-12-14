"use client";

import { useEffect, useId } from "react";
import { EmptyState } from "@/components/empty-state";
import { SidePanel } from "@/components/side-panel";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { Button } from "@/components/ui/button";
import { useDeliverOrder } from "@/features/production/api/use-deliver-order";
import { useProductionOrder } from "@/features/production/api/use-production-order";
import { DeliveryForm } from "@/features/production/components/delivery-form";
import { DeliveryFormFooter } from "@/features/production/components/delivery-form-footer";
import { DeliveryDraftProvider } from "@/features/production/context/delivery-draft-context";
import { type DeliverySubmission, notReadyMessage } from "@/features/production/schemas";
import { ApiError } from "@/lib/api/errors";

type DeliveryPanelProps = { orderId: number; open: boolean; onClose: () => void };

// The side panel to deliver one ready order: who receives it and their
// signature. It closes once delivered; the toast offers Deshacer.
export function DeliveryPanel({ orderId, open, onClose }: DeliveryPanelProps) {
  const formId = useId();
  const order = useProductionOrder(orderId);
  const deliver = useDeliverOrder();
  const { reset } = deliver;

  // A closed panel forgets the last attempt's errors.
  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  const data = order.data;
  const error = deliver.error;
  const notFound = order.error instanceof ApiError && order.error.status === 404;
  const ready = data?.status === "ready";
  const fieldErrors = error?.code === "invalid_fields" && error.fields ? error.fields : null;

  let banner: string | null = null;
  if (data && !ready) banner = notReadyMessage(data.status);
  else if (error?.status === 409) banner = notReadyMessage(error.currentStatus ?? data?.status ?? "");
  else if (error && !fieldErrors) banner = error.message;

  function confirm(delivery: DeliverySubmission) {
    if (!data) return;
    deliver.mutate({ order: data, ...delivery }, { onSuccess: onClose });
  }

  let body;
  if (data) {
    body = (
      <DeliveryForm
        order={data}
        formId={formId}
        defaultName={data.received_by ?? ""}
        onSubmit={confirm}
        pending={deliver.isPending}
        banner={banner}
        fieldErrors={fieldErrors}
      />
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
    <DeliveryDraftProvider>
      <SidePanel
        open={open}
        onOpenChange={(next) => !next && onClose()}
        title={data ? `Entregar pedido ${data.order_number}` : "Entregar pedido"}
        description={data?.customer}
        footer={
          data && <DeliveryFormFooter formId={formId} onCancel={onClose} pending={deliver.isPending} ready={ready} />
        }
      >
        {body}
      </SidePanel>
    </DeliveryDraftProvider>
  );
}
