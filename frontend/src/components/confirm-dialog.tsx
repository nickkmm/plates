"use client";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useReturnFocus } from "@/components/use-return-focus";

type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** What exactly will be lost. */
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  loading?: boolean;
  /** Where focus goes on close instead of back to the opener (gone once its item is removed); null keeps the default. */
  focusOnClose?: () => HTMLElement | null;
};

// Only for destructive actions (reversible ones get Undo instead). Focus
// starts on Cancel, the safe choice; Esc cancels. The dialog stays open after
// confirming until the screen closes it, so `loading` can show meanwhile.
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancelar",
  onConfirm,
  loading = false,
  focusOnClose,
}: ConfirmDialogProps) {
  const returnFocus = useReturnFocus();

  function closeAutoFocus(event: Event) {
    const target = focusOnClose?.();
    if (!target) return returnFocus.onCloseAutoFocus(event);
    event.preventDefault();
    target.focus({ preventScroll: true });
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent onOpenAutoFocus={returnFocus.onOpenAutoFocus} onCloseAutoFocus={closeAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle className="text-lg font-semibold">{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
          <Button variant="destructive" loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
