"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useMoveOrder } from "@/features/production/api/use-move-order";
import { DeliveryPanel } from "@/features/production/components/delivery-panel";
import { useBoardActions, useBoardState } from "@/features/production/context/production-board-context";

// What a card's step opens: the delivery panel for a ready order, and the
// confirmation before voiding a signed delivery (redoing it needs a new
// signature, so its toast offers no Deshacer).
export function ProductionDialogs() {
  const { deliveringId, voidingOrder } = useBoardState();
  const { setDeliveringId, setVoidingOrder } = useBoardActions();
  const move = useMoveOrder();

  // The last delivered order stays mounted while the panel closes.
  const [shownId, setShownId] = useState(deliveringId);
  if (deliveringId !== null && deliveringId !== shownId) setShownId(deliveringId);

  const confirmVoid = () => {
    if (!voidingOrder) return;
    move.mutate({ order: voidingOrder, type: "undo", undoable: false }, { onSettled: () => setVoidingOrder(null) });
  };

  return (
    <>
      {shownId !== null && (
        <DeliveryPanel key={shownId} orderId={shownId} open={deliveringId !== null} onClose={() => setDeliveringId(null)} />
      )}
      <ConfirmDialog
        open={voidingOrder !== null}
        onOpenChange={(open) => !open && !move.isPending && setVoidingOrder(null)}
        title={`¿Anular la entrega del pedido ${voidingOrder?.order_number ?? ""}?`}
        description="Se anula la entrega firmada y el pedido vuelve a Lista para entregar. Para entregarlo otra vez hace falta una firma nueva."
        confirmLabel="Anular entrega"
        onConfirm={confirmVoid}
        loading={move.isPending}
      />
    </>
  );
}
