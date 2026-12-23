"use client";

import { toastError, toastSuccess } from "@/components/toast";
import { useResubmitPedido } from "@/features/portal/api/use-resubmit-pedido";
import { PaymentDialog } from "@/features/portal/components/payment-dialog";
import { isNotEditable, plateCount, type PortalPedidoDetail, resendConfirmation } from "@/features/portal/schemas";
import type { ApiError } from "@/lib/api/errors";
import type { PaymentMethod } from "@/lib/plate-values";

type ResendDialogProps = { open: boolean; onOpenChange: (open: boolean) => void; pedido: PortalPedidoDetail };

export function ResendDialog({ open, onOpenChange, pedido }: ResendDialogProps) {
  const resubmit = useResubmitPedido(pedido.id);

  function handleClose() {
    resubmit.reset();
    onOpenChange(false);
  }

  async function handleSend(paymentMethod: PaymentMethod) {
    try {
      const { number } = await resubmit.mutateAsync({ storedMethod: pedido.payment_method, paymentMethod });
      toastSuccess(`Reenviamos tu pedido ${number}`);
      return true;
    } catch (error) {
      if (!isNotEditable(error as ApiError)) return false;
      toastError((error as ApiError).message);
      return true;
    }
  }

  return (
    <PaymentDialog
      open={open}
      title="Reenviar a INGSE"
      description={resendConfirmation(pedido.number, plateCount(pedido.lines))}
      sendLabel="Reenviar pedido"
      storedMethod={pedido.payment_method}
      sending={resubmit.isPending}
      error={resubmit.error?.message}
      onClose={handleClose}
      onSend={handleSend}
    />
  );
}
