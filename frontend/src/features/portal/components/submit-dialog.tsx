"use client";

import { useState } from "react";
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

export function SubmitDialog({ open, onOpenChange, count }: SubmitDialogProps) {
  const submit = useSubmitPedido();
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [confirming, setConfirming] = useState(false);
  const [missingMethod, setMissingMethod] = useState(false);

  function close(next: boolean) {
    if (!next) {
      setConfirming(false);
      setMissingMethod(false);
      submit.reset();
    }
    onOpenChange(next);
  }

  function handleContinue() {
    if (!method) return setMissingMethod(true);
    setConfirming(true);
  }

  function handleSend() {
    if (!method) return;
    submit.mutate(method, {
      onSuccess: (sent) => {
        toastSuccess(`Enviamos tu pedido ${sent.number}`);
        setMethod("");
        close(false);
      },
    });
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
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
                  <RadioGroupItem id={`payment-${value}`} value={value} />
                  <Label htmlFor={`payment-${value}`}>{value}</Label>
                </div>
              ))}
            </RadioGroup>
            {missingMethod && (
              <p id="payment-method-error" className="text-sm text-danger">
                {MSG_CHOOSE_METHOD}
              </p>
            )}
          </fieldset>
        )}
        <DialogFooter>
          {confirming ? (
            <>
              <Button type="button" variant="ghost" onClick={() => setConfirming(false)} disabled={submit.isPending}>
                Volver
              </Button>
              <Button type="button" variant="primary" loading={submit.isPending} onClick={handleSend}>
                Enviar pedido
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="ghost" onClick={() => close(false)}>
                Cancelar
              </Button>
              <Button type="button" variant="primary" onClick={handleContinue}>
                Continuar
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
