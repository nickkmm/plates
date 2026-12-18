import type { ComponentProps } from "react";
import { type FieldPathByValue, useController } from "react-hook-form";
import { TextField } from "@/features/orders/components/text-field";
import { useOrderEdit } from "@/features/orders/context/order-edit-context";
import type { EditFieldPath, OrderEditValues } from "@/features/orders/order-edit-schema";

type EditTextFieldProps = Omit<ComponentProps<typeof TextField>, "id" | "value" | "onChange" | "onBlur" | "error"> & {
  name: FieldPathByValue<OrderEditValues, string>;
};

// A text (or date) field of the order edit form, with its error under it.
export function EditTextField({ name, ...props }: EditTextFieldProps) {
  const { idOf, saving } = useOrderEdit();
  const { field, fieldState } = useController<OrderEditValues, typeof name>({ name });
  return (
    <TextField
      {...props}
      {...field}
      id={idOf(name as EditFieldPath)}
      error={fieldState.error?.message}
      readOnly={saving}
    />
  );
}
