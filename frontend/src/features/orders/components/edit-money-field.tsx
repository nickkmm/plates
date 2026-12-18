import { useController } from "react-hook-form";
import { describedByOf, FormField } from "@/components/form-field";
import { MoneyInput } from "@/components/money-input";
import { useOrderEdit } from "@/features/orders/context/order-edit-context";
import type { OrderEditValues } from "@/features/orders/order-edit-schema";

type EditMoneyFieldProps = { name: `lines.${number}.unit_price`; label: string; hint?: string };

// The editable price of a new row; blank leaves it to the current tariff.
export function EditMoneyField({ name, label, hint }: EditMoneyFieldProps) {
  const { idOf, saving } = useOrderEdit();
  const { field, fieldState } = useController<OrderEditValues, typeof name>({ name });
  const id = idOf(name);
  const error = fieldState.error?.message;
  return (
    <FormField id={id} label={label} error={error} hint={hint}>
      <MoneyInput
        {...field}
        id={id}
        readOnly={saving}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedByOf(id, error, hint)}
      />
    </FormField>
  );
}
