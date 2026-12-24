"use client";

import { toastSuccess } from "@/components/toast";
import { useSubmitPedido } from "@/features/portal/api/use-submit-pedido";
import { PaymentDialog } from "@/features/portal/components/payment-dialog";
import { sendConfirmation } from "@/features/portal/schemas";
import type { PaymentMethod } from "@/lib/plate-values";

type SubmitDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
};

export function SubmitDialog({ open, onOpenChange, count }: SubmitDialogProps) {
  const submit = useSubmitPedido();

  function handleClose() {
    submit.reset();
    onOpenChange(false);
  }

  async function handleSend(method: PaymentMethod) {
    try {
      const { number } = await submit.mutateAsync(method);
      toastSuccess(`Enviamos tu pedido ${number}`);
      return true;
    } catch {
      return false;
    }
  }

  return (
    <PaymentDialog
      open={open}
      title="Enviar a INGSE"
      description={sendConfirmation(count)}
      sendLabel="Enviar pedido"
      sending={submit.isPending}
      error={submit.error?.message}
      onClose={handleClose}
      onSend={handleSend}
    />
  );
}
