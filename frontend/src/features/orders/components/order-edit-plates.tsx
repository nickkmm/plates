"use client";

import { PlusIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { OrderEditPlateRow } from "@/features/orders/components/order-edit-plate-row";
import { PanelSection } from "@/features/orders/components/panel-section";
import { useOrderEdit } from "@/features/orders/context/order-edit-context";
import { newLine, type OrderEditValues, splitBatchLine } from "@/features/orders/order-edit-schema";
import type { Tariffs } from "@/features/orders/totals";
import { formatPlate } from "@/lib/format";

type OrderEditPlatesProps = { cities: readonly string[]; tariffs: Tariffs };

// The plate rows of the order being edited: add, remove (a saved plate asks
// first, it is deleted on save) and split a reposición batch into its plates.
export function OrderEditPlates({ cities, tariffs }: OrderEditPlatesProps) {
  const { idOf, saving } = useOrderEdit();
  const { control, getValues } = useFormContext<OrderEditValues>();
  const { fields, append, remove, replace } = useFieldArray({ control, name: "lines" });
  const addRef = useRef<HTMLButtonElement>(null);
  const [asking, setAsking] = useState<number | null>(null);
  // The field to focus once the rows on screen have changed.
  const focusAfterRender = useRef<(() => HTMLElement | null) | null>(null);
  const removedRow = useRef<number | null>(null);

  useEffect(() => {
    const target = focusAfterRender.current?.();
    focusAfterRender.current = null;
    target?.focus();
  });

  // After a removal, the row that took its place, or Agregar placa.
  const neighbourOf = (index: number) => () =>
    document.getElementById(idOf(`lines.${index}.plate_type`)) ?? addRef.current;

  function removeRow(index: number) {
    if (getValues(`lines.${index}.id`) === null) {
      remove(index);
      focusAfterRender.current = neighbourOf(index);
    } else {
      removedRow.current = null;
      setAsking(index);
    }
  }

  function confirmRemove() {
    if (asking === null) return;
    remove(asking);
    removedRow.current = asking;
    setAsking(null);
  }

  function addRow() {
    const index = fields.length;
    append(newLine(), { shouldFocus: false });
    focusAfterRender.current = () => document.getElementById(idOf(`lines.${index}.plate_type`));
  }

  function splitRow(index: number) {
    const lines = getValues("lines");
    replace([...lines.slice(0, index), ...splitBatchLine(lines[index]), ...lines.slice(index + 1)]);
    focusAfterRender.current = () => document.getElementById(idOf(`lines.${index}.plate_number`));
  }

  const askedNumber = asking === null ? "" : getValues(`lines.${asking}.plate_number`);

  return (
    <PanelSection title="Placas">
      {fields.length > 0 ? (
        <ul className="flex flex-col divide-y">
          {fields.map((field, index) => (
            <OrderEditPlateRow
              key={field.id}
              index={index}
              cities={cities}
              tariffs={tariffs}
              onRemove={() => removeRow(index)}
              onSplit={() => splitRow(index)}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">El pedido queda sin placas.</p>
      )}
      <Button ref={addRef} type="button" variant="ghost" onClick={addRow} disabled={saving} className="self-start">
        <PlusIcon aria-hidden="true" />
        Agregar placa
      </Button>
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
        title={askedNumber ? `¿Quitar la placa ${formatPlate(askedNumber)}?` : `¿Quitar la placa ${(asking ?? 0) + 1}?`}
        description="Se eliminará del pedido al guardar los cambios."
        confirmLabel="Quitar placa"
        onConfirm={confirmRemove}
        focusOnClose={() => (removedRow.current === null ? null : neighbourOf(removedRow.current)())}
      />
    </PanelSection>
  );
}
