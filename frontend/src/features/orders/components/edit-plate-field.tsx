import { useController } from "react-hook-form";
import { describedByOf, FormField } from "@/components/form-field";
import { PlateInput } from "@/components/plate-input";
import { useOrderEdit } from "@/features/orders/context/order-edit-context";
import { plateExample, validatePlate } from "@/features/orders/line-rules";
import type { OrderEditValues } from "@/features/orders/order-edit-schema";
import { PLATE_TYPES, type PlateType } from "@/features/orders/schemas";

type EditPlateFieldProps = {
  name: `lines.${number}.plate_number` | `lines.${number}.plate_to`;
  label: string;
  /** The row's plate type: the format checked and the colour of the drawn plate. */
  plateType: string;
  hint?: string;
};

function knownType(value: string): PlateType | "" {
  return (PLATE_TYPES as readonly string[]).includes(value) ? (value as PlateType) : "";
}

// A plate number of a row, upper-cased as typed and drawn as the real plate
// once its format is right.
export function EditPlateField({ name, label, plateType, hint }: EditPlateFieldProps) {
  const { idOf, saving } = useOrderEdit();
  const { field, fieldState } = useController<OrderEditValues, typeof name>({ name });
  const id = idOf(name);
  const error = fieldState.error?.message;
  const type = knownType(plateType);
  return (
    <FormField id={id} label={label} error={error} hint={hint}>
      <PlateInput
        {...field}
        id={id}
        plateType={plateType}
        preview={field.value !== "" && validatePlate(field.value, type) === null}
        placeholder={plateExample(type)}
        readOnly={saving}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedByOf(id, error, hint)}
        className="w-full"
      />
    </FormField>
  );
}
