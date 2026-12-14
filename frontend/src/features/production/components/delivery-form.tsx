"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { FormBanner } from "@/components/form-banner";
import { FormField, describedByOf } from "@/components/form-field";
import { SignaturePad, type SignaturePadHandle } from "@/components/signature-pad";
import { Input } from "@/components/ui/input";
import { useDeliveryDraft } from "@/features/production/context/delivery-draft-context";
import { type DeliveryOrder, DeliveryOrderSummary } from "@/features/production/components/delivery-order-summary";
import {
  type DeliveryFormInput,
  type DeliveryFormValues,
  type DeliverySubmission,
  deliveryFormSchema,
} from "@/features/production/schemas";

type DeliveryFormProps = {
  order: DeliveryOrder;
  /** The id the footer's submit button points at (form="..."). */
  formId: string;
  /** The name typed at the point of sale, or "". */
  defaultName: string;
  onSubmit: (delivery: DeliverySubmission) => void;
  pending?: boolean;
  /** The one message no field owns (the order changed status, a network error). */
  banner?: string | null;
  /** The API's invalid_fields: received_by_name, received_by_document, signature. */
  fieldErrors?: Readonly<Record<string, string>> | null;
};

// The body of the delivery panel: the order, who receives it and their
// signature. The footer reads the name and the signature through the draft.
export function DeliveryForm({
  order,
  formId,
  defaultName,
  onSubmit,
  pending = false,
  banner = null,
  fieldErrors = null,
}: DeliveryFormProps) {
  const pad = useRef<SignaturePadHandle>(null);
  const { setName, setSigned } = useDeliveryDraft();
  // The API's signature error shows until the pad changes.
  const [dismissed, setDismissed] = useState<DeliveryFormProps["fieldErrors"]>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<DeliveryFormInput, unknown, DeliveryFormValues>({
    resolver: zodResolver(deliveryFormSchema),
    // Validate a field when it first loses focus, then on every change.
    mode: "onTouched",
    defaultValues: { receivedByName: defaultName, receivedByDocument: "" },
  });
  const name = useWatch({ control, name: "receivedByName" });

  useEffect(() => setName(name ?? ""), [name, setName]);
  // A new form starts unsigned, whatever the last one left in the draft.
  useEffect(() => {
    setSigned(false);
    return () => setSigned(false);
  }, [setSigned]);

  useEffect(() => {
    if (fieldErrors?.received_by_name) setError("receivedByName", { type: "server", message: fieldErrors.received_by_name });
    if (fieldErrors?.received_by_document) {
      setError("receivedByDocument", { type: "server", message: fieldErrors.received_by_document });
    }
  }, [fieldErrors, setError]);
  const signatureError = fieldErrors && dismissed !== fieldErrors ? fieldErrors.signature : undefined;

  function signatureChanged(isEmpty: boolean) {
    setSigned(!isEmpty);
    setDismissed(fieldErrors);
  }

  async function submit(values: DeliveryFormValues) {
    if (!pad.current || pad.current.isEmpty()) return;
    const signature = await pad.current.toPng();
    onSubmit({ name: values.receivedByName, document: values.receivedByDocument, signature });
  }

  const nameError = errors.receivedByName?.message;
  const documentError = errors.receivedByDocument?.message;

  return (
    <form id={formId} noValidate onSubmit={(event) => void handleSubmit(submit)(event)} className="flex flex-col gap-5">
      {banner && <FormBanner message={banner} />}
      <DeliveryOrderSummary order={order} />
      <fieldset disabled={pending} className="contents">
        <FormField id={`${formId}-name`} label="Nombre de quien recibe" error={nameError}>
          <Input
            id={`${formId}-name`}
            className="h-11"
            autoComplete="off"
            required
            aria-invalid={nameError ? true : undefined}
            aria-describedby={describedByOf(`${formId}-name`, nameError)}
            {...register("receivedByName")}
          />
        </FormField>
        <FormField id={`${formId}-document`} label="Documento (opcional)" error={documentError}>
          <Input
            id={`${formId}-document`}
            className="h-11"
            autoComplete="off"
            aria-invalid={documentError ? true : undefined}
            aria-describedby={describedByOf(`${formId}-document`, documentError)}
            {...register("receivedByDocument")}
          />
        </FormField>
      </fieldset>
      <div className="flex flex-col gap-2">
        <SignaturePad
          ref={pad}
          id={`${formId}-signature`}
          label="Firma de quien recibe"
          clearLabel="Borrar firma"
          description="Firma con el dedo o el lápiz dentro del recuadro."
          onChange={signatureChanged}
          disabled={pending}
        />
        {signatureError && (
          <p id={`${formId}-signature-error`} role="alert" className="text-sm leading-normal text-danger">
            {signatureError}
          </p>
        )}
      </div>
    </form>
  );
}
