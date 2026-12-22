"use client";

import { useRef, useState } from "react";
import { FormBanner } from "@/components/form-banner";
import { toastSuccess } from "@/components/toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useSubmitPedido } from "@/features/portal/api/use-submit-pedido";
import { sendConfirmation } from "@/features/portal/schemas";
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/plate-values";

type SubmitDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
};

const MSG_CHOOSE_METHOD = "Elige la forma de pago.";

function optionId(method: PaymentMethod): string {
  return `payment-${method}`;
}

export function SubmitDialog({ open, onOpenChange, count }: SubmitDialogProps) {
  const submit = useSubmitPedido();
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [missingMethod, setMissingMethod] = useState(false);
  const sent = useRef(false);

  function close() {
    setMethod("");
    setMissingMethod(false);
    submit.reset();
    onOpenChange(false);
  }

  function handleOpenChange(next: boolean) {
    if (!next && !submit.isPending) close();
  }

  function handleSend() {
    if (!method) {
      setMissingMethod(true);
      document.getElementById(optionId(PAYMENT_METHODS[0]))?.focus();
      return;
    }
    submit.mutate(method, {
      onSuccess: ({ number }) => {
        sent.current = true;
        toastSuccess(`Enviamos tu pedido ${number}`);
        close();
      },
    });
  }

  function handleCloseAutoFocus(event: Event) {
    if (!sent.current) return;
    sent.current = false;
    event.preventDefault();
    document.getElementById("main")?.focus();
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent closeLabel="Cerrar" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader className="pr-10">
          <DialogTitle className="text-lg font-semibold">Enviar a INGSE</DialogTitle>
          <DialogDescription>{sendConfirmation(count)}</DialogDescription>
        </DialogHeader>
        {submit.error && <FormBanner message={submit.error.message} />}
        <fieldset className="flex flex-col gap-2" disabled={submit.isPending}>
          <legend className="mb-2 text-sm font-medium">
            Forma de pago<span aria-hidden="true">*</span>
          </legend>
          <RadioGroup
            value={method}
            onValueChange={(value) => {
              setMethod(value as PaymentMethod);
              setMissingMethod(false);
            }}
            aria-label="Forma de pago"
            aria-required
            aria-invalid={missingMethod || undefined}
            aria-describedby={missingMethod ? "payment-method-error" : undefined}
          >
            {PAYMENT_METHODS.map((value) => (
              <div key={value} className="flex min-h-11 items-center gap-3">
                <RadioGroupItem id={optionId(value)} value={value} />
                <Label htmlFor={optionId(value)}>{value}</Label>
              </div>
            ))}
          </RadioGroup>
          {missingMethod && (
            <p id="payment-method-error" role="alert" className="text-sm text-danger">
              {MSG_CHOOSE_METHOD}
            </p>
          )}
        </fieldset>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={close} disabled={submit.isPending}>
            Cancelar
          </Button>
          <Button type="button" variant="primary" loading={submit.isPending} onClick={handleSend}>
            Enviar pedido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
