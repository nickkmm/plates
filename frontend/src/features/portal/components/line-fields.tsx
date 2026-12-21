"use client";

import type { KeyboardEvent } from "react";
import { describedByOf, FormField } from "@/components/form-field";
import { PlateInput } from "@/components/plate-input";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { PlatesPerNumberField } from "@/features/portal/components/plates-per-number-field";
import { PlateTypeField } from "@/features/portal/components/plate-type-field";
import { takesTwoPlates } from "@/features/portal/plate-range";
import type { FieldErrors, LineDraft, LineField } from "@/features/portal/schemas";

const RANGE_QUANTITY_HINT = "Se calcula con el rango.";

type LineFieldsProps = {
  idPrefix: string;
  draft: LineDraft;
  errors: FieldErrors;
  onChange: (field: LineField, value: string) => void;
  onBlur: (field: LineField) => void;
  onKeyDown?: (event: KeyboardEvent) => void;
};

export function LineFields({ idPrefix, draft, errors, onChange, onBlur, onKeyDown }: LineFieldsProps) {
  const id = (field: LineField) => `${idPrefix}-${field}`;
  const range = draft.line_type === "rango";

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2" onKeyDown={onKeyDown}>
      <fieldset className="flex flex-col gap-2 sm:col-span-2">
        <legend className="mb-2 text-sm font-medium">Tipo de línea</legend>
        <RadioGroup
          value={draft.line_type}
          onValueChange={(value) => onChange("line_type", value)}
          onBlur={() => onBlur("line_type")}
          className="flex gap-6"
          aria-label="Tipo de línea"
        >
          {(["placa", "rango"] as const).map((value) => (
            <div key={value} className="flex min-h-11 items-center gap-2">
              <RadioGroupItem id={`${id("line_type")}-${value}`} value={value} />
              <Label htmlFor={`${id("line_type")}-${value}`}>{value === "placa" ? "Placa" : "Rango"}</Label>
            </div>
          ))}
        </RadioGroup>
      </fieldset>
      <div className="sm:col-span-2">
        <PlateTypeField
          id={id("plate_type")}
          value={draft.plate_type}
          error={errors.plate_type}
          onChange={(value) => onChange("plate_type", value)}
          onBlur={() => onBlur("plate_type")}
        />
      </div>
      <FormField id={id("plate_number")} label={range ? "Desde" : "Placa"} error={errors.plate_number} required>
        <PlateInput
          id={id("plate_number")}
          value={draft.plate_number}
          plateType={draft.plate_type}
          onChange={(value) => onChange("plate_number", value)}
          onBlur={() => onBlur("plate_number")}
          aria-required
          aria-invalid={errors.plate_number ? true : undefined}
          aria-describedby={describedByOf(id("plate_number"), errors.plate_number)}
        />
      </FormField>
      {range && (
        <FormField id={id("plate_to")} label="Hasta" error={errors.plate_to} required>
          <PlateInput
            id={id("plate_to")}
            value={draft.plate_to}
            plateType={draft.plate_type}
            onChange={(value) => onChange("plate_to", value)}
            onBlur={() => onBlur("plate_to")}
            aria-required
            aria-invalid={errors.plate_to ? true : undefined}
            aria-describedby={describedByOf(id("plate_to"), errors.plate_to)}
          />
        </FormField>
      )}
      {range && takesTwoPlates(draft.plate_type) && (
        <PlatesPerNumberField
          id={id("plates_per_number")}
          value={draft.plates_per_number}
          onChange={(value) => onChange("plates_per_number", value)}
          onBlur={() => onBlur("plates_per_number")}
        />
      )}
      <FormField
        id={id("quantity")}
        label="Cantidad"
        error={errors.quantity}
        hint={range ? RANGE_QUANTITY_HINT : undefined}
        required={!range}
      >
        <Input
          id={id("quantity")}
          inputMode="numeric"
          value={draft.quantity}
          readOnly={range}
          onChange={(event) => onChange("quantity", event.target.value)}
          onBlur={() => onBlur("quantity")}
          className="h-11 max-w-28 read-only:bg-muted"
          aria-required={!range}
          aria-invalid={errors.quantity ? true : undefined}
          aria-describedby={describedByOf(id("quantity"), errors.quantity, range ? RANGE_QUANTITY_HINT : undefined)}
        />
      </FormField>
      <div className="sm:col-span-2">
        <FormField
          id={id("city")}
          label="Ciudad"
          error={errors.city}
          hint="Para las placas que no dependen de una ciudad usa COLOMBIA."
          required
        >
          <Input
            id={id("city")}
            value={draft.city}
            autoComplete="off"
            onChange={(event) => onChange("city", event.target.value)}
            onBlur={() => onBlur("city")}
            className="h-11"
            aria-required
            aria-invalid={errors.city ? true : undefined}
            aria-describedby={describedByOf(
              id("city"),
              errors.city,
              "Para las placas que no dependen de una ciudad usa COLOMBIA.",
            )}
          />
        </FormField>
      </div>
    </div>
  );
}
