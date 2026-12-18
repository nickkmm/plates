import { type FieldPathByValue, useController } from "react-hook-form";
import { describedByOf, FormField } from "@/components/form-field";
import { SuggestInput } from "@/components/suggest-input";
import { useOrderEdit } from "@/features/orders/context/order-edit-context";
import type { EditFieldPath, OrderEditValues } from "@/features/orders/order-edit-schema";

type EditSuggestFieldProps = {
  name: FieldPathByValue<OrderEditValues, string>;
  label: string;
  suggestions: readonly string[];
  /** The suggestion list's accessible name. */
  listLabel: string;
  hint?: string;
  required?: boolean;
};

// A text field of the order edit form that suggests values but takes any text.
export function EditSuggestField({ name, label, suggestions, listLabel, hint, required }: EditSuggestFieldProps) {
  const { idOf, saving } = useOrderEdit();
  const { field, fieldState } = useController<OrderEditValues, typeof name>({ name });
  const id = idOf(name as EditFieldPath);
  const error = fieldState.error?.message;
  return (
    <FormField id={id} label={label} error={error} hint={hint} required={required}>
      <SuggestInput
        {...field}
        id={id}
        suggestions={suggestions}
        listLabel={listLabel}
        readOnly={saving}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedByOf(id, error, hint)}
      />
    </FormField>
  );
}
