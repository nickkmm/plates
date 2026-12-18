import { type FieldPathByValue, useController } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useOrderEdit } from "@/features/orders/context/order-edit-context";
import type { EditFieldPath, OrderEditValues } from "@/features/orders/order-edit-schema";

type EditCheckFieldProps = {
  name: FieldPathByValue<OrderEditValues, boolean>;
  label: string;
  /** A switch for a setting of the whole order, a checkbox for one row. */
  control?: "checkbox" | "switch";
  hint?: string;
};

// A yes/no field of the order edit form, its label beside it.
export function EditCheckField({ name, label, control = "checkbox", hint }: EditCheckFieldProps) {
  const { idOf, saving } = useOrderEdit();
  const {
    field: { value, onChange, ...field },
  } = useController<OrderEditValues, typeof name>({ name });
  const id = idOf(name as EditFieldPath);
  const Control = control === "switch" ? Switch : Checkbox;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-h-11 items-center gap-3">
        <Control
          {...field}
          id={id}
          checked={value}
          onCheckedChange={(checked) => onChange(checked === true)}
          disabled={saving}
          aria-describedby={hint ? `${id}-hint` : undefined}
        />
        <Label htmlFor={id}>{label}</Label>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-sm leading-normal text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
