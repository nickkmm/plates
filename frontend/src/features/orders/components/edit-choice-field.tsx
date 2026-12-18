import { type FieldPathByValue, useController } from "react-hook-form";
import { ChoiceField } from "@/features/orders/components/choice-field";
import { useOrderEdit } from "@/features/orders/context/order-edit-context";
import type { EditFieldPath, OrderEditValues } from "@/features/orders/order-edit-schema";

type EditChoiceFieldProps = {
  name: FieldPathByValue<OrderEditValues, string>;
  label: string;
  options: readonly string[];
  /** Adds an option for no value. */
  noneLabel?: string;
  required?: boolean;
  /** Called after the value changes, to update the fields that follow it. */
  onValueChange?: (value: string) => void;
};

// A select of a closed vocabulary in the order edit form.
export function EditChoiceField({ name, onValueChange, ...props }: EditChoiceFieldProps) {
  const { idOf, saving } = useOrderEdit();
  const {
    field: { value, onChange, onBlur },
    fieldState,
  } = useController<OrderEditValues, typeof name>({ name });
  return (
    <ChoiceField<string>
      {...props}
      id={idOf(name as EditFieldPath)}
      value={value}
      onChange={(next) => {
        onChange(next);
        onValueChange?.(next);
      }}
      onBlur={onBlur}
      error={fieldState.error?.message}
      disabled={saving}
    />
  );
}
