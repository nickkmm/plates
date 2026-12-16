"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useDraftActions } from "@/features/orders/context/order-draft-context";
import { useSaving } from "@/features/orders/context/order-save-context";
import { isBlankDraft } from "@/features/orders/draft-schema";
import { clearStoredOrderDraft } from "@/lib/order-draft-storage";

// "Descartar borrador": asks only when there is something to lose.
export function DiscardDraftButton() {
  const [asking, setAsking] = useState(false);
  const { dispatch, getDraft } = useDraftActions();
  const saving = useSaving();

  function discard() {
    dispatch({ type: "reset" });
    clearStoredOrderDraft();
    setAsking(false);
  }

  return (
    <>
      <Button
        variant="ghost"
        disabled={saving}
        onClick={() => (isBlankDraft(getDraft()) ? discard() : setAsking(true))}
      >
        Descartar borrador
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Descartar el borrador"
        description="Se borra todo lo que escribiste en este pedido. No se puede deshacer."
        confirmLabel="Descartar borrador"
        onConfirm={discard}
      />
    </>
  );
}
