import { cn } from "cn";
import { FlagIcon, TriangleAlertIcon } from "lucide-react";
import { Plate } from "@/components/plate";
import { StatusBadge } from "@/components/status-badge";
import {
  type DeclarationSummary,
  STAGE_TONES,
  flagLabel,
  flaggedCardsText,
  reasonsText,
  stageLabel,
} from "@/features/declarations/schemas";
import { PRODUCTION_STATUS_LABELS } from "@/features/production";
import { formatDateTime } from "@/lib/format";

const SHOWN_PLATES = 2;

type DeclarationRowProps = {
  declaration: DeclarationSummary;
  selected: boolean;
  onSelect: () => void;
  /** Enter: open it and move the focus to the detail. */
  onOpen: () => void;
};

// One declaration in the list: number, date, declarant, plates, reasons,
// stage, flags and, once attended, its order. The open one is marked with an
// accent bar and a heavier weight, not by colour alone.
export function DeclarationRow({ declaration, selected, onSelect, onOpen }: DeclarationRowProps) {
  const { cards } = declaration;
  const shown = cards.plates.slice(0, SHOWN_PLATES);
  const more = cards.plates.length - shown.length;
  const order = declaration.attended_order;
  return (
    <button
      type="button"
      data-declaration-id={declaration.id}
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
        <span className={cn("tabular-nums text-foreground", selected && "font-semibold")}>
          #{declaration.id}
          <span className="ml-2 font-normal text-muted-foreground">{formatDateTime(declaration.created_at)}</span>
        </span>
        <StatusBadge tone={STAGE_TONES[declaration.stage] ?? "neutral"} label={stageLabel(declaration.stage)} />
      </span>
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <span className={cn("truncate text-foreground", selected ? "font-semibold" : "font-medium")}>
          {declaration.declarant.name || "Sin nombre"}
        </span>
        <span className="text-xs text-muted-foreground">{declaration.acting_as}</span>
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {shown.length > 0 && (
          <span className="flex flex-wrap items-center gap-1">
            {shown.map((plate, index) => (
              <Plate key={`${plate}-${index}`} number={plate} type={cards.plate_types[index] ?? ""} />
            ))}
            {more > 0 && <span className="text-xs text-muted-foreground">+{more}</span>}
          </span>
        )}
        {cards.reasons.length > 0 && (
          <span className={cn("flex items-center gap-1 text-xs", cards.has_loss ? "font-semibold text-foreground" : "text-muted-foreground")}>
            {cards.has_loss && <TriangleAlertIcon aria-hidden="true" className="size-3.5 text-danger" />}
            {reasonsText(cards.reasons)}
          </span>
        )}
      </span>
      {declaration.review_flags.length > 0 && (
        <span className="flex items-start gap-1 text-xs text-foreground">
          <FlagIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-warning" />
          <span>
            {declaration.review_flags.map(flagLabel).join(", ")}
            {cards.flagged_numbers.length > 0 && ` ${flaggedCardsText(cards.flagged_numbers)}`}
          </span>
        </span>
      )}
      {order && (
        <span className="text-xs text-muted-foreground">
          Pedido {order.order_number}, {PRODUCTION_STATUS_LABELS[order.production_status] ?? order.production_status}
        </span>
      )}
    </button>
  );
}
