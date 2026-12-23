"use client";

import { type FormEvent, useId, useState } from "react";
import { describedByOf, FormField } from "@/components/form-field";
import { SuggestInput } from "@/components/suggest-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type CaseChanges, type CaseField, type CorrectionValues, toChanges } from "@/features/duplicates/cases";
import type { ApiError } from "@/lib/api/errors";

const LABELS: Record<CaseField, string> = {
  order_number: "N.º de pedido correcto",
  city: "Ciudad",
  quantity: "Cantidad",
  phone: "Teléfono",
  document_number: "Número de documento",
};
const HINTS: Partial<Record<CaseField, string>> = {
  phone: "Déjalo vacío si no lo sabes.",
  document_number: "Déjalo vacío si el documento no es de este cliente.",
};

type CaseCorrectionFormProps = {
  fields: readonly CaseField[];
  initial: CorrectionValues;
  cities: readonly string[];
  onSubmit: (changes: CaseChanges) => void;
  onCancel: () => void;
  error: ApiError | null;
  saving: boolean;
};

export function CaseCorrectionForm({ fields, initial, cities, onSubmit, onCancel, error, saving }: CaseCorrectionFormProps) {
  const id = useId();
  const [values, setValues] = useState(initial);
  const [typedErrors, setTypedErrors] = useState<CorrectionValues>({});
  const [edited, setEdited] = useState<ApiError | null>(null);
  const serverErrors = error !== edited ? error?.fields : undefined;

  function change(field: CaseField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setTypedErrors((current) => ({ ...current, [field]: undefined }));
    setEdited(error);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = toChanges(fields, values);
    if ("errors" in result) setTypedErrors(result.errors);
    else onSubmit(result.changes);
  }

  return (
    <form noValidate aria-label="Corregir el dato" onSubmit={submit} className="flex flex-col gap-4 border-t pt-4">
      {fields.map((field, index) => {
        const message = typedErrors[field] ?? serverErrors?.[field];
        const control = {
          id: `${id}-${field}`,
          value: values[field] ?? "",
          autoFocus: index === 0,
          readOnly: saving,
          "aria-invalid": message ? (true as const) : undefined,
          "aria-describedby": describedByOf(`${id}-${field}`, message, HINTS[field]),
        };
        return (
          <FormField key={field} id={control.id} label={LABELS[field]} error={message} hint={HINTS[field]}>
            {field === "city" ? (
              <SuggestInput {...control} onChange={(value) => change(field, value)} suggestions={cities} listLabel="Ciudades" />
            ) : (
              <Input
                {...control}
                inputMode={field === "document_number" ? "text" : "numeric"}
                autoComplete="off"
                onChange={(event) => change(field, event.target.value)}
                className="h-11 max-w-60"
              />
            )}
          </FormField>
        );
      })}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          Guardar corrección
        </Button>
      </div>
    </form>
  );
}
