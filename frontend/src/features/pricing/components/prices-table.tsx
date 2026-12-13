import { useCallback, useEffect, useMemo, useRef } from "react";
import { createDataTableColumnHelper, DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PlateTypeChip } from "@/features/pricing/components/plate-type-chip";
import { PriceCell } from "@/features/pricing/components/price-cell";
import { PriceEditingProvider, usePriceEditing } from "@/features/pricing/context/price-editing-context";
import { useWideScreen } from "@/features/pricing/hooks/use-wide-screen";
import type { PlateTypePrice } from "@/features/pricing/schemas";
import { formatDateTime } from "@/lib/format";

type PricesTableProps = {
  prices: PlateTypePrice[];
  loading?: boolean;
  /** The load error's message, with a retry. */
  error?: string | null;
  onRetry?: () => void;
  /** The plate type whose price is being edited; one at a time. */
  editing?: string | null;
  saving?: boolean;
  /** The edited price's error, shown under the field. */
  fieldError?: string | null;
  onEdit: (plateType: string) => void;
  onSave: (row: PlateTypePrice, value: number | null) => void;
  onCancel: () => void;
  onInput?: () => void;
  onCheck?: (value: number | null) => void;
};

function EditablePriceCell({ row }: { row: PlateTypePrice }) {
  const { editing, saving, fieldError, onEdit, onSave, onCancel, onInput, onCheck, registerTrigger } =
    usePriceEditing();
  const type = row.plate_type;
  return (
    <PriceCell
      row={row}
      editing={editing === type}
      saving={saving}
      error={fieldError}
      onEdit={() => onEdit(type)}
      onSave={(value) => onSave(row, value)}
      onCancel={onCancel}
      onInput={onInput}
      onCheck={onCheck}
      triggerRef={(button) => registerTrigger(type, button)}
    />
  );
}

const helper = createDataTableColumnHelper<PlateTypePrice>();

// Built once: the edit state reaches the Precio cells through context.
const COLUMNS = helper.columns([
  helper.accessor("plate_type", {
    header: "Tipo de placa",
    enableSorting: false,
    cell: ({ getValue }) => <PlateTypeChip type={getValue()} />,
  }),
  helper.accessor("unit_price", {
    // The same box and padding as the shown price, so the label ends above the figures.
    header: () => <span className="block w-24 px-3 text-right md:w-36">Precio</span>,
    meta: { label: "Precio" },
    enableSorting: false,
    cell: ({ row }) => <EditablePriceCell row={row.original} />,
  }),
  helper.accessor((row) => (row.updated_at ? formatDateTime(row.updated_at) : ""), {
    id: "updated_at",
    header: "Actualizado",
    enableSorting: false,
  }),
  helper.accessor((row) => row.updated_by ?? "", {
    id: "updated_by",
    header: "Actualizado por",
    enableSorting: false,
  }),
]);

// The price of each plate type, edited in place. When the editor closes,
// focus goes back to that row's edit button.
export function PricesTable({
  prices,
  loading = false,
  error = null,
  onRetry,
  editing = null,
  saving = false,
  fieldError = null,
  onEdit,
  onSave,
  onCancel,
  onInput,
  onCheck,
}: PricesTableProps) {
  // Below md only the type and the price fit a phone without sideways scroll.
  const wide = useWideScreen();
  const triggers = useRef(new Map<string, HTMLButtonElement>());
  const previous = useRef(editing);
  useEffect(() => {
    if (editing === null && previous.current !== null) triggers.current.get(previous.current)?.focus();
    previous.current = editing;
  }, [editing]);

  const registerTrigger = useCallback((plateType: string, button: HTMLButtonElement | null) => {
    if (button) triggers.current.set(plateType, button);
    else triggers.current.delete(plateType);
  }, []);

  const editState = useMemo(
    () => ({ editing, saving, fieldError, onEdit, onSave, onCancel, onInput, onCheck, registerTrigger }),
    [editing, saving, fieldError, onEdit, onSave, onCancel, onInput, onCheck, registerTrigger],
  );

  return (
    <TooltipProvider>
      <PriceEditingProvider value={editState}>
        <DataTable
          label="Precios"
          columns={COLUMNS}
          data={prices}
          getRowId={(row) => row.plate_type}
          columnVisibility={{ updated_at: wide, updated_by: wide }}
          loading={loading}
          loadingRows={7}
          loadingLabel="Cargando precios"
          error={
            error && (
              <EmptyState
                message={`No pudimos cargar los precios. ${error}`}
                action={
                  <Button variant="ghost" onClick={onRetry}>
                    Reintentar
                  </Button>
                }
              />
            )
          }
        />
      </PriceEditingProvider>
    </TooltipProvider>
  );
}
