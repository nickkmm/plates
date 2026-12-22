"use client";

import type { KeyboardEvent } from "react";
import { describedByOf, FormField } from "@/components/form-field";
import { SuggestInput } from "@/components/suggest-input";
import { Input } from "@/components/ui/input";
import { usePortalCities } from "@/features/portal/api/use-portal-cities";
import { OptionField } from "@/features/portal/components/option-field";
import { PlateNumberField } from "@/features/portal/components/plate-number-field";
import { PlateTypeField } from "@/features/portal/components/plate-type-field";
import { RangeTotal } from "@/features/portal/components/range-total";
import { takesTwoPlates } from "@/features/portal/plate-range";
import { type FieldErrors, type LineDraft, type LineField, PLATES_PER_NUMBER, platesLabel } from "@/features/portal/schemas";

const CITY_HINT = "Escribe las primeras letras y elígela. Si la placa no lleva ciudad, elige COLOMBIA.";
const LINE_TYPE_OPTIONS = [
  { value: "placa", label: "Una placa" },
  { value: "rango", label: "Un rango" },
] as const;
const PLATES_PER_CAR_OPTIONS = PLATES_PER_NUMBER.map((plates) => ({ value: plates, label: platesLabel(Number(plates)) }));

type LineFieldsProps = {
  idPrefix: string;
  draft: LineDraft;
  errors: FieldErrors;
  onChange: (field: LineField, value: string) => void;
  onBlur: (field: LineField) => void;
  onKeyDown?: (event: KeyboardEvent) => void;
};

export function LineFields({ idPrefix, draft, errors, onChange, onBlur, onKeyDown }: LineFieldsProps) {
  const cities = usePortalCities();
  const range = draft.line_type === "rango";
  const field = (name: LineField) => ({
    id: `${idPrefix}-${name}`,
    value: draft[name],
    error: errors[name],
    onChange: (value: string) => onChange(name, value),
    onBlur: () => onBlur(name),
  });
  const quantity = field("quantity");
  const city = field("city");

  return (
    <div className="@container" onKeyDown={onKeyDown}>
      <div className="grid grid-cols-1 gap-x-4 gap-y-5 @md:grid-cols-2">
        <div className="@md:col-span-2">
          <OptionField {...field("line_type")} legend="Qué vas a agregar" legendHidden options={LINE_TYPE_OPTIONS} />
        </div>
        <div className="@md:col-span-2">
          <PlateTypeField {...field("plate_type")} />
        </div>
        <PlateNumberField {...field("plate_number")} label={range ? "Desde" : "Placa"} plateType={draft.plate_type} />
        {range ? (
          <>
            <PlateNumberField {...field("plate_to")} label="Hasta" plateType={draft.plate_type} />
            {takesTwoPlates(draft.plate_type) && (
              <OptionField {...field("plates_per_number")} legend="Placas por carro" options={PLATES_PER_CAR_OPTIONS} />
            )}
            <RangeTotal id={quantity.id} quantity={draft.quantity} error={errors.quantity} />
          </>
        ) : (
          <FormField id={quantity.id} label="Cantidad" error={quantity.error} required>
            <Input
              id={quantity.id}
              inputMode="numeric"
              value={quantity.value}
              onChange={(event) => quantity.onChange(event.target.value)}
              onBlur={quantity.onBlur}
              className="h-11 max-w-28"
              aria-required
              aria-invalid={quantity.error ? true : undefined}
              aria-describedby={describedByOf(quantity.id, quantity.error)}
            />
          </FormField>
        )}
        <div className="@md:col-span-2">
          <FormField id={city.id} label="Ciudad" error={city.error} hint={CITY_HINT} required>
            <SuggestInput
              id={city.id}
              value={city.value}
              suggestions={cities}
              listLabel="Ciudades"
              onChange={city.onChange}
              onBlur={city.onBlur}
              aria-required
              aria-invalid={city.error ? true : undefined}
              aria-describedby={describedByOf(city.id, city.error, CITY_HINT)}
            />
          </FormField>
        </div>
      </div>
    </div>
  );
}
