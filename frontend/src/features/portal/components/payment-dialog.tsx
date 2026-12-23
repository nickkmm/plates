"use client";

import { useRef, useState } from "react";
import { FormBanner } from "@/components/form-banner";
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
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/plate-values";

type PaymentDialogProps = {
  open: boolean;
  title: string;
  description: string;
  sendLabel: string;
  storedMethod?: string;
  sending: boolean;
  error?: string;
  onClose: () => void;
  onSend: (method: PaymentMethod) => Promise<boolean>;
};

const MSG_CHOOSE_METHOD = "Elige la forma de pago.";

function optionId(method: PaymentMethod): string {
  return `payment-${method}`;
}

export function PaymentDialog({
  open,
  title,
  description,
  sendLabel,
  storedMethod = "",
  sending,
  error,
  onClose,
  onSend,
}: PaymentDialogProps) {
  const [chosen, setChosen] = useState<PaymentMethod | null>(null);
  const [missingMethod, setMissingMethod] = useState(false);
  const sent = useRef(false);
  const method = chosen ?? PAYMENT_METHODS.find((value) => value === storedMethod);

  function close() {
    setChosen(null);
    setMissingMethod(false);
    onClose();
  }

  function handleOpenChange(next: boolean) {
    if (!next && !sending) close();
  }

  async function handleSend() {
    if (!method) {
      setMissingMethod(true);
      document.getElementById(optionId(PAYMENT_METHODS[0]))?.focus();
      return;
    }
    if (await onSend(method)) {
      sent.current = true;
      close();
    }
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
          <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {error && <FormBanner message={error} />}
        <fieldset className="flex flex-col gap-2" disabled={sending}>
          <legend className="mb-2 text-sm font-medium">
            Forma de pago<span aria-hidden="true">*</span>
          </legend>
          <RadioGroup
            value={method ?? ""}
            onValueChange={(value) => {
              setChosen(value as PaymentMethod);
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
          <Button type="button" variant="ghost" onClick={close} disabled={sending}>
            Cancelar
          </Button>
          <Button type="button" variant="primary" loading={sending} onClick={handleSend}>
            {sendLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
