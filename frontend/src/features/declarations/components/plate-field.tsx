"use client";

import { useController, useWatch } from "react-hook-form";
import { errorIdOf, FormField } from "@/components/form-field";
import { PlateInput } from "@/components/plate-input";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";
import { useRecheckRepeated } from "@/features/declarations/hooks/use-recheck-repeated";
import { MAX_LENGTHS, plateFormatError } from "@/features/declarations/schemas";

export function PlateField({ position }: { position: number }) {
  const name = `cards.${position}.plate_number` as const;
  const { control } = useDeclarationForm();
  const recheckRepeated = useRecheckRepeated();
  const vehicleType = useWatch({ control, name: `cards.${position}.vehicle_type` });
  const {
    field: { ref, ...field },
    fieldState,
  } = useController({ control, name });

  const validate = (plate: string) => plateFormatError(plate, vehicleType);
  // PlateInput shows the format error itself: never two messages at once.
  const error = field.value && validate(field.value) ? undefined : fieldState.error?.message;

  return (
    <FormField id={name} label="Placa" error={error}>
      <PlateInput
        id={name}
        name={name}
        ref={ref}
        value={field.value}
        onChange={(plate) => {
          field.onChange(plate);
          recheckRepeated(name);
        }}
        onBlur={field.onBlur}
        validate={validate}
        plateType={vehicleType}
        maxLength={MAX_LENGTHS.plate_number}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorIdOf(name) : undefined}
      />
    </FormField>
  );
}
