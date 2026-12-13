import { PencilIcon } from "lucide-react";
import type { Ref } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PriceEditor } from "@/features/pricing/components/price-editor";
import type { PlateTypePrice } from "@/features/pricing/schemas";
import { formatCurrency } from "@/lib/format";

type PriceCellProps = {
  row: PlateTypePrice;
  editing: boolean;
  saving?: boolean;
  error?: string | null;
  onEdit: () => void;
  onSave: (value: number | null) => void;
  onCancel: () => void;
  onInput?: () => void;
  onCheck?: (value: number | null) => void;
  /** The edit button, focused again when the editor closes. */
  triggerRef?: Ref<HTMLButtonElement>;
};

// The Precio cell: the price (or "Sin tarifa") and its edit button, or the
// editor in the same 44px box and slot, so the row does not move.
export function PriceCell({
  row,
  editing,
  saving,
  error,
  onEdit,
  onSave,
  onCancel,
  onInput,
  onCheck,
  triggerRef,
}: PriceCellProps) {
  if (editing) {
    return (
      <PriceEditor
        plateType={row.plate_type}
        initial={row.unit_price}
        saving={saving}
        error={error}
        onSave={onSave}
        onCancel={onCancel}
        onInput={onInput}
        onCheck={onCheck}
      />
    );
  }

  return (
    <div className="flex w-48 items-center gap-1 md:w-60">
      {/* A click on the price edits it too; keyboard users have the button. */}
      <div
        onClick={onEdit}
        className="flex h-11 w-24 cursor-pointer items-center justify-end rounded-md px-3 tabular-nums hover:bg-muted md:w-36"
      >
        {row.unit_price === null ? (
          <span className="text-muted-foreground">Sin tarifa</span>
        ) : (
          formatCurrency(row.unit_price)
        )}
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            ref={triggerRef}
            variant="ghost"
            size="icon"
            className="border-transparent"
            aria-label={`Editar precio de ${row.plate_type}`}
            onClick={onEdit}
          >
            <PencilIcon aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Editar precio</TooltipContent>
      </Tooltip>
    </div>
  );
}
