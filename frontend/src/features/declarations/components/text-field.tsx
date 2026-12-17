"use client";

import type { ComponentProps } from "react";
import { type FieldPathByValue, useController } from "react-hook-form";
import { errorIdOf, FormField } from "@/components/form-field";
import { Input } from "@/components/ui/input";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";
import type { DeclarationFormValues } from "@/features/declarations/schemas";

export type TextFieldName = FieldPathByValue<DeclarationFormValues, string>;

type TextFieldProps = Pick<
  ComponentProps<"input">,
  "type" | "inputMode" | "autoComplete" | "autoCapitalize" | "maxLength"
> & {
  name: TextFieldName;
  label: string;
  optional?: boolean;
  /** After the value changed. */
  onChanged?: () => void;
};

export function TextField({ name, label, optional = false, onChanged, ...input }: TextFieldProps) {
  const { control } = useDeclarationForm();
  const { field, fieldState } = useController({ control, name });
  const error = fieldState.error?.message;

  return (
    <FormField id={name} label={optional ? `${label} (opcional)` : label} error={error}>
      <Input
        {...input}
        {...field}
        id={name}
        onChange={(event) => {
          field.onChange(event);
          onChanged?.();
        }}
        required={!optional}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorIdOf(name) : undefined}
        className="h-11"
      />
    </FormField>
  );
}
