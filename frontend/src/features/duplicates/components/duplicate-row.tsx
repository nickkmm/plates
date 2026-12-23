import { cn } from "cn";
import { StatusBadge } from "@/components/status-badge";
import { PlateNumber } from "@/features/duplicates/components/plate-number";
import type { DuplicatePlate } from "@/features/duplicates/schemas";
import { formatDate } from "@/lib/format";

type DuplicateRowProps = {
  plate: DuplicatePlate;
  selected: boolean;
  onSelect: () => void;
  /** Enter: open it and move the focus to the pane. */
  onOpen: () => void;
};

// One flagged plate in the list: its number, its order and the customer. The
// open one is marked with an accent bar and a heavier weight, not by colour
// alone.
export function DuplicateRow({ plate, selected, onSelect, onOpen }: DuplicateRowProps) {
  const { order } = plate;
  return (
    <button
      type="button"
      data-plate-id={plate.id}
      aria-current={selected ? "true" : undefined}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        onOpen();
      }}
      className={cn(
        "relative flex w-full flex-col gap-1.5 px-4 py-3 text-left text-sm hover:bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring",
        selected && "bg-muted before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-primary",
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <PlateNumber plate={plate} />
        {plate.is_voided && <StatusBadge tone="danger" label="Anulada" />}
      </span>
      <StatusBadge tone="warning" label="Placa duplicada" />
      <span className={cn("text-foreground", selected ? "font-semibold" : "font-medium")}>
        Pedido {order.order_number}
        <span className="ml-2 font-normal text-muted-foreground tabular-nums">{formatDate(order.order_date)}</span>
      </span>
      <span className="w-full truncate text-muted-foreground">{order.customer}</span>
    </button>
  );
}
