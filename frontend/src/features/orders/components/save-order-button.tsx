"use client";

import { KeyboardHint } from "@/components/keyboard-hint";
import { Button } from "@/components/ui/button";
import { useReading } from "@/features/orders/context/order-prefill-context";
import { useSaveActions, useSaveState } from "@/features/orders/context/order-save-context";
import { cn } from "@/lib/utils";

// "Guardar pedido", in the summary and in the bottom bar. It stays clickable
// with errors: the save shows them. It waits while a file is read.
export function SaveOrderButton({ showShortcut = false, className }: { showShortcut?: boolean; className?: string }) {
  const { saving } = useSaveState();
  const { save } = useSaveActions();
  const reading = useReading();
  return (
    <Button
      variant="primary"
      size="lg"
      loading={saving}
      disabled={reading}
      onClick={save}
      aria-keyshortcuts="Control+Enter"
      className={className}
    >
      Guardar pedido
      {showShortcut && (
        <span aria-hidden="true" className={cn("ml-1 font-normal")}>
          <KeyboardHint keys="Ctrl+Enter" />
        </span>
      )}
    </Button>
  );
}
