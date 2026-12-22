"use client";

import { CityField } from "@/features/declarations/components/city-field";
import { LossNote } from "@/features/declarations/components/loss-note";
import { PlateField } from "@/features/declarations/components/plate-field";
import { QuantityField } from "@/features/declarations/components/quantity-field";
import { RadioField } from "@/features/declarations/components/radio-field";
import { SelectField } from "@/features/declarations/components/select-field";
import { TextField } from "@/features/declarations/components/text-field";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";
import { useRecheckRepeated } from "@/features/declarations/hooks/use-recheck-repeated";
import { defaultQuantityFor, type DeclarationRules, MAX_LENGTHS, reasonLabel } from "@/features/declarations/schemas";

const PAIR = "grid items-start gap-5 sm:grid-cols-2";

export function OwnershipCardFields({ position, rules }: { position: number; rules: DeclarationRules }) {
  const { getValues, setValue, trigger } = useDeclarationForm();
  const recheckRepeated = useRecheckRepeated();
  const card = `cards.${position}` as const;

  // The quantity and the plate format both depend on the type.
  const applyType = (vehicleType: string) => {
    setValue(`${card}.plate_quantity`, defaultQuantityFor(rules, vehicleType), { shouldValidate: true });
    if (getValues(`${card}.plate_number`)) void trigger(`${card}.plate_number`);
  };

  return (
    <>
      <div className={PAIR}>
        <SelectField
          name={`${card}.vehicle_type`}
          label="Tipo de vehículo"
          options={rules.vehicle_types}
          onChanged={applyType}
        />
        <PlateField position={position} />
      </div>
      <TextField
        name={`${card}.transit_license`}
        label="Licencia de tránsito No."
        autoComplete="off"
        autoCapitalize="characters"
        maxLength={MAX_LENGTHS.transit_license}
        onChanged={() => recheckRepeated(`${card}.transit_license`)}
      />
      <div className={PAIR}>
        <TextField
          name={`${card}.engine_number`}
          label="No. Motor"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={MAX_LENGTHS.engine_number}
          optional
        />
        <TextField
          name={`${card}.chassis_number`}
          label="No. Chasis"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={MAX_LENGTHS.chassis_number}
          optional
        />
      </div>
      <div className={PAIR}>
        <CityField
          name={`${card}.registered_in`}
          label="Matriculado en"
          cities={rules.cities}
          maxLength={MAX_LENGTHS.registered_in}
        />
        <TextField
          name={`${card}.vehicle_brand`}
          label="Marca"
          autoComplete="off"
          maxLength={MAX_LENGTHS.vehicle_brand}
          optional
        />
      </div>
      <RadioField
        name={`${card}.reason`}
        label="Motivo de la solicitud"
        options={rules.reasons.map((reason) => ({ value: reason, label: reasonLabel(reason) }))}
      />
      <LossNote position={position} />
      <QuantityField position={position} rules={rules} />
    </>
  );
}
