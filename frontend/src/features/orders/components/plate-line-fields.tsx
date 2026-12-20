import type { ReactNode } from "react";
import { describedByOf, FormField } from "@/components/form-field";
import { MoneyInput } from "@/components/money-input";
import { SuggestInput } from "@/components/suggest-input";
import { ChoiceField } from "@/features/orders/components/choice-field";
import { PlateField } from "@/features/orders/components/plate-field";
import { TextField } from "@/features/orders/components/text-field";
import { type DraftLine, LINE_TYPES, type LineType } from "@/features/orders/draft-schema";
import { LINE_TYPE_LABELS, requiresCity, takesPlate, takesRangeEnd } from "@/features/orders/line-rules";
import { REASONS } from "@/features/orders/schemas";
import { PLATE_TYPES, type PlateType } from "@/lib/plate-values";
import { cn } from "@/lib/utils";

export type LineField =
  | "plate_number" | "plate_to" | "quantity" | "city" | "reason" | "vehicle_brand" | "unit_price" | "line_type" | "plate_type";

type PlateLineFieldsProps = {
  line: DraftLine;
  /** What Valor shows: the typed price or the tariff. */
  price: number | null;
  cities: readonly string[];
  idOf: (field: LineField) => string;
  errorOf: (field: LineField) => string | undefined;
  /** The warnings a loaded draft left on the line's fields. */
  noticeOf?: (field: LineField) => string | undefined;
  /** The early warning of the plate field, in an element with this id. */
  warning: { id: string; node: ReactNode };
  onLineType: (type: LineType) => void;
  onPlateType: (type: PlateType) => void;
  onText: (field: "plate_number" | "plate_to" | "quantity" | "reason" | "vehicle_brand", value: string) => void;
  onCity: (city: string) => void;
  onPrice: (price: number | null) => void;
  onBlur: (field: LineField) => void;
  disabled?: boolean;
};

// The fields of one plate line: only the ones its type takes.
export function PlateLineFields({
  line, price, cities, idOf, errorOf, noticeOf, warning, onLineType, onPlateType, onText, onCity, onPrice, onBlur, disabled,
}: PlateLineFieldsProps) {
  const isRange = takesRangeEnd(line.line_type);
  // A lone plate shares its row with the city, and the three short fields the next one.
  const third = takesPlate(line.line_type) && !isRange ? "sm:col-span-2" : "sm:col-span-3";
  const field = (name: LineField) => ({
    id: idOf(name), error: errorOf(name), notice: noticeOf?.(name), onBlur: () => onBlur(name), disabled,
  });
  const city = field("city");
  const value = field("unit_price");

  return (
    <div className="grid grid-cols-6 items-start gap-x-3 gap-y-4">
      <div className="col-span-6 sm:col-span-2">
        <ChoiceField
          {...field("line_type")}
          label="Tipo de línea"
          options={LINE_TYPES}
          labels={LINE_TYPE_LABELS}
          value={line.line_type}
          onChange={(type) => type && onLineType(type)}
        />
      </div>
      <div className="col-span-4 sm:col-span-3">
        <ChoiceField
          {...field("plate_type")}
          label="Tipo de placa"
          required
          options={PLATE_TYPES}
          value={line.plate_type}
          onChange={(type) => type && onPlateType(type)}
        />
      </div>
      <div className="col-span-2 sm:col-span-1">
        <TextField
          {...field("quantity")}
          label="Cantidad"
          inputMode="numeric"
          className="tabular-nums"
          value={line.quantity}
          onChange={(text) => onText("quantity", text)}
        />
      </div>
      {takesPlate(line.line_type) && (
        <div className="col-span-6 sm:col-span-3">
          <PlateField
            {...field("plate_number")}
            label={isRange ? "Desde" : "Placa"}
            line={line}
            value={line.plate_number}
            onChange={(text) => onText("plate_number", text)}
            required={isRange}
            warning={warning}
          />
        </div>
      )}
      {isRange && (
        <div className="col-span-6 sm:col-span-3">
          <PlateField
            {...field("plate_to")}
            label="Hasta"
            line={line}
            value={line.plate_to}
            onChange={(text) => onText("plate_to", text)}
            required
          />
        </div>
      )}
      <div className="col-span-6 sm:col-span-3">
        <FormField id={city.id} label="Ciudad" error={city.error} notice={city.notice} required={requiresCity(line.line_type)}>
          <SuggestInput
            id={city.id}
            listLabel="Ciudades"
            suggestions={cities}
            value={line.city}
            onChange={onCity}
            onBlur={city.onBlur}
            disabled={disabled}
            aria-required={requiresCity(line.line_type) || undefined}
            aria-invalid={city.error ? true : undefined}
            aria-describedby={describedByOf(city.id, city.error, undefined, city.notice)}
          />
        </FormField>
      </div>
      <div className={cn("col-span-3", third)}>
        <FormField id={value.id} label="Valor" error={value.error}>
          <MoneyInput id={value.id} value={price} onChange={onPrice} onBlur={value.onBlur} disabled={disabled} />
        </FormField>
      </div>
      <div className={cn("col-span-3", third)}>
        <ChoiceField
          {...field("reason")}
          label="Motivo"
          options={REASONS}
          noneLabel="Sin motivo"
          value={line.reason}
          onChange={(reason) => onText("reason", reason)}
        />
      </div>
      <div className={cn("col-span-6", third)}>
        <TextField
          {...field("vehicle_brand")}
          label="Marca del vehículo"
          value={line.vehicle_brand}
          onChange={(text) => onText("vehicle_brand", text)}
        />
      </div>
    </div>
  );
}
