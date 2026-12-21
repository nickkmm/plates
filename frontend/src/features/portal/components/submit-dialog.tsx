"use client";

import { type MouseEvent, useRef, useState } from "react";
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

const DOUBLE_CLICK_MS = 400;
const MSG_CHOOSE_METHOD = "Elige la forma de pago.";

function optionId(method: PaymentMethod): string {
  return `payment-${method}`;
}

export function SubmitDialog({ open, onOpenChange, count }: SubmitDialogProps) {
  const submit = useSubmitPedido();
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [confirming, setConfirming] = useState(false);
  const [missingMethod, setMissingMethod] = useState(false);
  const confirmingSince = useRef(0);

  function close() {
    setConfirming(false);
    setMissingMethod(false);
    submit.reset();
    onOpenChange(false);
  }

  function handleOpenChange(next: boolean) {
    if (!next && !submit.isPending) close();
  }

  function handleContinue(event: MouseEvent) {
    if (!method) {
      setMissingMethod(true);
      document.getElementById(optionId(PAYMENT_METHODS[0]))?.focus();
      return;
    }
    confirmingSince.current = event.timeStamp;
    setConfirming(true);
  }

  function handleSend(event: MouseEvent) {
    if (!method || event.timeStamp - confirmingSince.current < DOUBLE_CLICK_MS) return;
    submit.mutate(method, {
      onSuccess: (sent) => {
        toastSuccess(`Enviamos tu pedido ${sent.number}`);
        setMethod("");
        close();
      },
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent closeLabel="Cerrar">
        <DialogHeader>
          <DialogTitle>Enviar a INGSE</DialogTitle>
          <DialogDescription>{confirming ? sendConfirmation(count) : "Elige cómo vas a pagar este pedido."}</DialogDescription>
        </DialogHeader>
        {submit.error && <FormBanner message={submit.error.message} />}
        {!confirming && (
          <fieldset className="flex flex-col gap-2">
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
        )}
        <DialogFooter>
          {confirming ? (
            <>
              <Button key="back" type="button" variant="ghost" autoFocus onClick={() => setConfirming(false)} disabled={submit.isPending}>
                Volver
              </Button>
              <Button key="send" type="button" variant="primary" loading={submit.isPending} onClick={handleSend}>
                Enviar pedido
              </Button>
            </>
          ) : (
            <>
              <Button key="cancel" type="button" variant="ghost" onClick={close}>
                Cancelar
              </Button>
              <Button key="continue" type="button" variant="primary" onClick={handleContinue}>
                Continuar
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
