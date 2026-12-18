"use client";

import { useId, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormBanner } from "@/components/form-banner";
import { SidePanel } from "@/components/side-panel";
import { useDeleteOrder } from "@/features/orders/api/use-delete-order";
import { useOrder } from "@/features/orders/api/use-order";
import { useUpdateOrder } from "@/features/orders/api/use-update-order";
import { OrderEditFooter } from "@/features/orders/components/order-edit-footer";
import { OrderEditForm } from "@/features/orders/components/order-edit-form";
import { OrderPanelActions } from "@/features/orders/components/order-panel-actions";
import { OrderPanelBody } from "@/features/orders/components/order-panel-body";
import { deleteDescription, type OrderUpdate } from "@/features/orders/order-edit-schema";
import { DeliveryPanel } from "@/features/production";
import { ApiError } from "@/lib/api/errors";
import { usePermission } from "@/lib/auth";

type OrderPanelProps = { orderId: number; open: boolean; onClose: () => void };

// The side panel of one order: read mode with its actions (Editar, Entregar,
// Eliminar pedido), and edit mode, a form over the same order. Entregar opens
// the production delivery panel in its place, one sheet at a time.
export function OrderPanel({ orderId, open, onClose }: OrderPanelProps) {
  const formId = useId();
  const order = useOrder(orderId, { enabled: open });
  const update = useUpdateOrder(orderId);
  const remove = useDeleteOrder();
  const canEdit = usePermission("orders.capture");
  const mayDeliver = usePermission("production.deliver");
  const canDelete = usePermission("records.delete");
  const canViewProduction = usePermission("production.view");
  const canReviewDeclarations = usePermission("declarations.review");
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [delivering, setDelivering] = useState(false);
  // The delivery panel stays mounted while it closes.
  const [deliveryShown, setDeliveryShown] = useState(false);
  const data = order.data;
  const canDeliver = mayDeliver && data?.production_status === "ready";

  function stopEditing() {
    setEditing(false);
    setDirty(false);
    update.reset();
  }

  function close() {
    stopEditing();
    setDiscarding(false);
    remove.reset();
    onClose();
  }

  function startEditing() {
    remove.reset();
    setEditing(true);
  }

  function save(body: OrderUpdate) {
    update.mutate(body, { onSuccess: stopEditing });
  }

  function confirmDelete() {
    if (!data) return;
    remove.mutate(data, { onSuccess: close, onSettled: () => setDeleting(false) });
  }

  function deliver() {
    setDeliveryShown(true);
    setDelivering(true);
  }

  let footer = null;
  if (data && editing) {
    footer = <OrderEditFooter formId={formId} onCancel={stopEditing} saving={update.isPending} />;
  } else if (data && (canEdit || canDeliver || canDelete)) {
    footer = (
      <OrderPanelActions
        canEdit={canEdit}
        canDeliver={canDeliver}
        canDelete={canDelete}
        onEdit={startEditing}
        onDeliver={deliver}
        onDelete={() => setDeleting(true)}
      />
    );
  }

  return (
    <>
      <SidePanel
        open={open && !delivering}
        // A form with changes asks before it is thrown away.
        onOpenChange={(next) => !next && (editing && dirty ? setDiscarding(true) : close())}
        title={data ? `Pedido ${data.order_number}` : "Pedido"}
        footer={footer}
      >
        {data && editing ? (
          <OrderEditForm
            order={data}
            formId={formId}
            onSubmit={save}
            error={update.error}
            saving={update.isPending}
            onDirtyChange={setDirty}
          />
        ) : (
          <div className="flex flex-col gap-4">
            {remove.error && <FormBanner message={remove.error.message} />}
            <OrderPanelBody
              order={data}
              notFound={order.error instanceof ApiError && order.error.status === 404}
              error={order.error?.message ?? null}
              onRetry={() => void order.refetch()}
              onClose={close}
              canViewProduction={canViewProduction}
              canReviewDeclarations={canReviewDeclarations}
            />
          </div>
        )}
      </SidePanel>
      {deliveryShown && <DeliveryPanel orderId={orderId} open={open && delivering} onClose={() => setDelivering(false)} />}
      <ConfirmDialog
        open={deleting}
        onOpenChange={(next) => !next && !remove.isPending && setDeleting(false)}
        title={`¿Eliminar el pedido ${data?.order_number ?? ""}?`}
        description={data ? deleteDescription(data.order_number, data.plate_count) : ""}
        confirmLabel="Eliminar pedido"
        onConfirm={confirmDelete}
        loading={remove.isPending}
      />
      <ConfirmDialog
        open={discarding}
        onOpenChange={(next) => !next && setDiscarding(false)}
        title="¿Descartar los cambios?"
        description="Se pierden los cambios que hiciste en este pedido; el pedido guardado no cambia."
        confirmLabel="Descartar cambios"
        onConfirm={close}
      />
    </>
  );
}
