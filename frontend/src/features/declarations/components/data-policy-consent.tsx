"use client";

import { useController } from "react-hook-form";
import { errorIdOf } from "@/components/form-field";
import { Checkbox } from "@/components/ui/checkbox";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";

const ID = "accept_data_policy";

export function DataPolicyConsent() {
  const { control } = useDeclarationForm();
  const {
    field: { ref, ...field },
    fieldState,
  } = useController({ control, name: ID });
  const error = fieldState.error?.message;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={ID} className="flex min-h-11 items-start gap-3 py-2.5 leading-normal">
        <Checkbox
          id={ID}
          ref={ref}
          checked={field.value}
          onCheckedChange={(checked) => field.onChange(checked === true)}
          onBlur={field.onBlur}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorIdOf(ID) : undefined}
          className="mt-0.5 size-5 bg-card"
        />
        Autorizo el tratamiento de mis datos personales en los términos descritos
      </label>
      {error && (
        <p id={errorIdOf(ID)} className="text-sm leading-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
