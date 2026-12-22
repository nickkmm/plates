"use client";

import { useController } from "react-hook-form";
import { errorIdOf, FormField } from "@/components/form-field";
import { SuggestInput } from "@/components/suggest-input";
import type { TextFieldName } from "@/features/declarations/components/text-field";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";

type CityFieldProps = { name: TextFieldName; label: string; cities: readonly string[]; maxLength: number };

export function CityField({ name, label, cities, maxLength }: CityFieldProps) {
  const { control } = useDeclarationForm();
  const { field, fieldState } = useController({ control, name });
  const error = fieldState.error?.message;

  return (
    <FormField id={name} label={label} error={error}>
      <SuggestInput
        {...field}
        id={name}
        listLabel="Ciudades"
        suggestions={cities}
        maxLength={maxLength}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorIdOf(name) : undefined}
      />
    </FormField>
  );
}
