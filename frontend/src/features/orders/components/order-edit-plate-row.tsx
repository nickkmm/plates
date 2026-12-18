import { useId } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { EditCheckField } from "@/features/orders/components/edit-check-field";
import { EditChoiceField } from "@/features/orders/components/edit-choice-field";
import { EditMoneyField } from "@/features/orders/components/edit-money-field";
import { EditPlateField } from "@/features/orders/components/edit-plate-field";
import { EditSuggestField } from "@/features/orders/components/edit-suggest-field";
import { EditTextField } from "@/features/orders/components/edit-text-field";
import { useOrderEdit } from "@/features/orders/context/order-edit-context";
import { type OrderEditValues, plateTypeOptions, splitCount } from "@/features/orders/order-edit-schema";
import { REASONS } from "@/features/orders/schemas";
import type { Tariffs } from "@/features/orders/totals";
import { formatCurrency } from "@/lib/format";

type OrderEditPlateRowProps = {
  index: number;
  /** City suggestions, most used first. */
  cities: readonly string[];
  /** The current tariffs, which prefill a new row's price. */
  tariffs: Tariffs;
  onRemove: () => void;
  onSplit: () => void;
};

// One plate of the order being edited. A saved plate keeps its price, shown
// as text; a new one takes the tariff of its type in an editable Valor.
export function OrderEditPlateRow({ index, cities, tariffs, onRemove, onSplit }: OrderEditPlateRowProps) {
  const headingId = useId();
  const { saving } = useOrderEdit();
  const { setValue } = useFormContext<OrderEditValues>();
  const line = useWatch<OrderEditValues, `lines.${number}`>({ name: `lines.${index}` });
  const isNew = line.id === null;
  const split = splitCount(line);

  function prefillPrice(type: string) {
    const tariff = tariffs.get(type);
    if (isNew && tariff !== undefined) setValue(`lines.${index}.unit_price`, tariff, { shouldDirty: true });
  }

  return (
    <li aria-labelledby={headingId} className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h4 id={headingId} className="text-sm font-semibold text-foreground">
            Placa {index + 1}
          </h4>
          {isNew && <StatusBadge tone="info" label="Nueva" />}
        </div>
        <div className="flex items-center gap-3">
          {!isNew && (
            <p className="text-sm text-muted-foreground">
              Valor{" "}
              <span className="text-foreground tabular-nums">
                {line.unit_price === null ? "Sin tarifa" : formatCurrency(line.unit_price)}
              </span>
            </p>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onRemove}
            disabled={saving}
            aria-label={`Quitar placa ${index + 1}`}
          >
            Quitar
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <EditChoiceField
          name={`lines.${index}.plate_type`}
          label="Tipo"
          options={plateTypeOptions(line.plate_type)}
          onValueChange={prefillPrice}
          required
        />
        <EditTextField name={`lines.${index}.quantity`} label="Cantidad" inputMode="numeric" required />
        <EditPlateField
          name={`lines.${index}.plate_number`}
          label="Placa"
          plateType={line.plate_type}
          hint={line.card_transit_license ? `Tarjeta: ${line.card_transit_license}` : undefined}
        />
        <EditPlateField name={`lines.${index}.plate_to`} label="Hasta" plateType={line.plate_type} />
        <EditSuggestField name={`lines.${index}.city`} label="Ciudad" suggestions={cities} listLabel="Ciudades" />
        <EditChoiceField name={`lines.${index}.reason`} label="Motivo" options={REASONS} noneLabel="Sin motivo" />
        <EditTextField name={`lines.${index}.vehicle_brand`} label="Marca" />
        {isNew && <EditMoneyField name={`lines.${index}.unit_price`} label="Valor" hint="En blanco toma la tarifa vigente." />}
        <div className="col-span-2">
          <EditCheckField name={`lines.${index}.is_plate_annulled`} label="Placa anulada" />
        </div>
      </div>
      {split !== null && (
        <Button type="button" variant="ghost" size="sm" onClick={onSplit} disabled={saving} className="self-start">
          Separar en {split} placas
        </Button>
      )}
    </li>
  );
}
