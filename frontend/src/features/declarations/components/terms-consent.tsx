"use client";

import { errorIdOf } from "@/components/form-field";
import { Checkbox } from "@/components/ui/checkbox";
import { useAttachmentActions, useAttachments } from "@/features/declarations/context/attachments-context";

const ID = "accept_terms";

export function TermsConsent() {
  const { termsAccepted, errors } = useAttachments();
  const { acceptTerms } = useAttachmentActions();
  const error = errors[ID];

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={ID} className="flex min-h-11 items-start gap-3 py-2.5 leading-normal">
        <Checkbox
          id={ID}
          checked={termsAccepted}
          onCheckedChange={(checked) => acceptTerms(checked === true)}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorIdOf(ID) : undefined}
          className="mt-0.5 size-5 bg-card"
        />
        He leído y entiendo el aviso legal y acepto la declaración
      </label>
      {error && (
        <p id={errorIdOf(ID)} className="text-sm leading-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
