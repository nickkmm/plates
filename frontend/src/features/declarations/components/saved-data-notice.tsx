"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";

// Phones and counter devices can be shared: says what stays on the device and
// offers to erase it.
export function SavedDataNotice({ onErase }: { onErase: () => void }) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-4">
      <p className="text-sm leading-normal text-muted-foreground">Guardamos lo que escribes en este dispositivo.</p>
      <Button type="button" variant="ghost" onClick={() => setConfirming(true)}>
        Borrar mis datos
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="¿Borrar los datos de tu declaración?"
        description="Se borrarán tus datos, tus autorizaciones y las tarjetas de propiedad que agregaste. No podrás recuperarlos."
        confirmLabel="Borrar mis datos"
        onConfirm={() => {
          setConfirming(false);
          onErase();
        }}
      />
    </div>
  );
}
