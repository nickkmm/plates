"use client";

import { useController } from "react-hook-form";
import { RadioCards } from "@/features/declarations/components/radio-cards";
import type { TextFieldName } from "@/features/declarations/components/text-field";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";

type RadioFieldProps = {
  name: TextFieldName;
  label: string;
  options: readonly { value: string; label: string }[];
  inline?: boolean;
};

export function RadioField({ name, label, options, inline }: RadioFieldProps) {
  const { control } = useDeclarationForm();
  const {
    field: { ref, ...field },
    fieldState,
  } = useController({ control, name });

  return (
    <RadioCards
      id={name}
      ref={ref}
      label={label}
      options={options}
      value={field.value}
      onChange={field.onChange}
      onBlur={field.onBlur}
      error={fieldState.error?.message}
      inline={inline}
    />
  );
}
