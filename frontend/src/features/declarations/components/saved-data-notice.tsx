"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";

// Phones and counter devices can be shared: says what stays on the device and
// offers to erase everything.
export function SavedDataNotice({ onErase, disabled = false }: { onErase: () => void; disabled?: boolean }) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-4">
      <p className="text-sm leading-normal text-muted-foreground">
        Guardamos lo que escribes en este dispositivo. Las fotos y la firma no se guardan.
      </p>
      <Button type="button" variant="ghost" disabled={disabled} onClick={() => setConfirming(true)}>
        Borrar mis datos
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="¿Borrar los datos de tu declaración?"
        description="Se borrarán tus datos, tus autorizaciones, las tarjetas de propiedad que agregaste, las fotos y la firma. No podrás recuperarlos."
        confirmLabel="Borrar mis datos"
        onConfirm={() => {
          setConfirming(false);
          onErase();
        }}
      />
    </div>
  );
}
