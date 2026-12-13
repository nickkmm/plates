"use client";

import { useCallback, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { toastError, toastSuccess } from "@/components/toast";
import { usePrices } from "@/features/pricing/api/use-prices";
import { useUpdatePrice } from "@/features/pricing/api/use-update-price";
import { PricesTable } from "@/features/pricing/components/prices-table";
import { type PlateTypePrice, validatePrice } from "@/features/pricing/schemas";
import { ApiError, UNEXPECTED_MESSAGE } from "@/lib/api/errors";

function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : UNEXPECTED_MESSAGE;
}

// /prices: the price of each plate type, edited one row at a time. A field
// error stays under the field; any other error is a toast and the editor
// stays open with what was typed.
export function PricesView() {
  const list = usePrices();
  const update = useUpdatePrice();
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const edit = useCallback((plateType: string) => {
    setEditing(plateType);
    setFieldError(null);
  }, []);

  const cancel = useCallback(() => {
    setEditing(null);
    setFieldError(null);
  }, []);

  const clearError = useCallback(() => setFieldError(null), []);
  const check = useCallback((value: number | null) => setFieldError(validatePrice(value)), []);

  const { mutateAsync } = update;
  const save = useCallback(
    async (row: PlateTypePrice, value: number | null): Promise<void> => {
      const invalid = validatePrice(value);
      if (invalid || value === null) {
        setFieldError(invalid);
        return;
      }
      if (value === row.unit_price) {
        cancel();
        return;
      }
      const plateType = row.plate_type;
      const previous = row.unit_price;
      setSaving(true);
      try {
        await mutateAsync({ plateType, unitPrice: value });
      } catch (error) {
        const message = error instanceof ApiError ? error.fields?.unit_price : undefined;
        if (message) setFieldError(message);
        else toastError(messageOf(error));
        return;
      } finally {
        setSaving(false);
      }
      cancel();
      // "Sin tarifa" can't be restored: the API has no way to clear a price.
      const undo =
        previous === null
          ? undefined
          : {
              onUndo: () => {
                mutateAsync({ plateType, unitPrice: previous }).then(
                  () => toastSuccess(`Precio de ${plateType} restaurado`),
                  (error: unknown) => toastError(messageOf(error)),
                );
              },
            };
      toastSuccess(`Precio de ${plateType} guardado`, { undo });
    },
    [mutateAsync, cancel],
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Precios"
        description="Precio sugerido para cada tipo de placa. Puedes cambiarlo en cada pedido."
      />
      <PricesTable
        prices={list.data ?? []}
        loading={list.isPending}
        error={list.error?.message ?? null}
        onRetry={() => void list.refetch()}
        editing={editing}
        saving={saving}
        fieldError={fieldError}
        onEdit={edit}
        onSave={save}
        onCancel={cancel}
        onInput={clearError}
        onCheck={check}
      />
    </div>
  );
}
