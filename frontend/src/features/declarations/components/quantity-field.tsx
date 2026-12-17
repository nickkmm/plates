"use client";

import { useController, useWatch } from "react-hook-form";
import { SelectControl } from "@/features/declarations/components/select-control";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";
import { type DeclarationRules, maxPlatesFor } from "@/features/declarations/schemas";

type QuantityFieldProps = { position: number; rules: Pick<DeclarationRules, "max_plates_by_type"> };

// How many plates of the card to make: 1 up to what its vehicle type carries.
export function QuantityField({ position, rules }: QuantityFieldProps) {
  const name = `cards.${position}.plate_quantity` as const;
  const { control } = useDeclarationForm();
  const vehicleType = useWatch({ control, name: `cards.${position}.vehicle_type` });
  const {
    field: { ref, ...field },
    fieldState,
  } = useController({ control, name });

  return (
    <SelectControl
      id={name}
      ref={ref}
      label="Cantidad de placas"
      options={Array.from({ length: maxPlatesFor(rules, vehicleType) }, (_, index) => String(index + 1))}
      value={String(field.value)}
      onChange={(value) => field.onChange(Number(value))}
      onBlur={field.onBlur}
      error={fieldState.error?.message}
    />
  );
}
