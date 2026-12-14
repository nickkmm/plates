"use client";

import { Dialog as DialogPrimitive } from "radix-ui";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

type WallDisplayProps = {
  onExit: () => void;
  children: ReactNode;
};

// The board for a wall screen in the workshop: a full-viewport layer over the
// shell (no sidebar, no top bar), read-only. Esc or the button returns to
// the normal board.
export function WallDisplay({ onExit, children }: WallDisplayProps) {
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onExit()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // The layer itself takes focus, so no ring sits on the exit button
          // of a screen nobody touches.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          className="fixed inset-0 z-50 flex flex-col gap-6 overflow-y-auto bg-background p-6 text-foreground outline-none"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <DialogPrimitive.Title className="text-3xl font-semibold">Producción</DialogPrimitive.Title>
            <Button variant="ghost" size="lg" onClick={onExit}>
              Salir de pantalla grande
            </Button>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
