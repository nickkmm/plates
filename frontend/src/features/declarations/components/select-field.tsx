"use client";

import { useController } from "react-hook-form";
import { SelectControl } from "@/features/declarations/components/select-control";
import type { TextFieldName } from "@/features/declarations/components/text-field";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";

type SelectFieldProps = {
  name: TextFieldName;
  label: string;
  options: readonly string[];
  /** After the value changed. */
  onChanged?: (value: string) => void;
};

export function SelectField({ name, label, options, onChanged }: SelectFieldProps) {
  const { control } = useDeclarationForm();
  const {
    field: { ref, ...field },
    fieldState,
  } = useController({ control, name });

  return (
    <SelectControl
      id={name}
      ref={ref}
      label={label}
      options={options}
      value={field.value}
      onChange={(value) => {
        field.onChange(value);
        onChanged?.(value);
      }}
      onBlur={field.onBlur}
      error={fieldState.error?.message}
    />
  );
}
