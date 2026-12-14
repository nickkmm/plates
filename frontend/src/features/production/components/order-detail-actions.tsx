"use client";

import { Undo2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMoveOrder } from "@/features/production/api/use-move-order";
import { useBoardActions } from "@/features/production/context/production-board-context";
import { ADVANCE_LABELS, PRODUCTION_STATUS_LABELS, type ProductionOrder } from "@/features/production/schemas";
import { previousStatus } from "@/features/production/steps";

type OrderDetailActionsProps = {
  order: Pick<ProductionOrder, "id" | "order_number" | "status">;
  canForward: boolean;
  canBack: boolean;
  /** Closes the order panel: Entregar opens the delivery panel instead. */
  onClose: () => void;
};

// The order panel's steps, with the card's rules: Entregar on a ready order
// closes this panel and opens the delivery panel (one sheet at a time), and
// undoing a delivery asks first. The panel shows the new status once the
// move refetches the order.
export function OrderDetailActions({ order, canForward, canBack, onClose }: OrderDetailActionsProps) {
  const { setDeliveringId, setVoidingOrder } = useBoardActions();
  const move = useMoveOrder();
  const previous = previousStatus(order.status);

  const forward = () => {
    if (order.status !== "ready") return move.mutate({ order, type: "advance" });
    onClose();
    setDeliveringId(order.id);
  };
  const back = () => (order.status === "delivered" ? setVoidingOrder(order) : move.mutate({ order, type: "undo" }));

  return (
    <>
      {canBack && previous && (
        <Button variant="ghost" onClick={back} disabled={move.isPending}>
          <Undo2Icon aria-hidden="true" />
          Devolver a {PRODUCTION_STATUS_LABELS[previous]}
        </Button>
      )}
      {canForward && (
        <Button variant={order.status === "ready" ? "primary" : "default"} onClick={forward} disabled={move.isPending}>
          {ADVANCE_LABELS[order.status]}
        </Button>
      )}
    </>
  );
}
