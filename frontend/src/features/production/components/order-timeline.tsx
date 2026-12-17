import { Undo2Icon } from "lucide-react";
import { PRODUCTION_STATUS_LABELS, type ProductionOrder } from "@/features/production/schemas";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type ProductionEvent = ProductionOrder["events"][number];

const label = (status: string) => PRODUCTION_STATUS_LABELS[status] ?? status;

// The status history, oldest first, on a connector line. A step back reads
// "Devolución" and has its own marker, so it never looks like an advance.
export function OrderTimeline({ events }: { events: ProductionEvent[] }) {
  if (events.length === 0) return <p className="text-sm text-muted-foreground">Sin cambios todavía</p>;
  return (
    <ol className="flex flex-col">
      {events.map((event, index) => {
        const undo = event.type === "undo";
        return (
          <li key={index} className="relative flex gap-3 pb-4 last:pb-0">
            {index < events.length - 1 && (
              <span aria-hidden="true" className="absolute top-5 bottom-0 left-[9px] w-px bg-border" />
            )}
            <span
              aria-hidden="true"
              className={cn(
                "mt-0.5 flex size-[19px] shrink-0 items-center justify-center rounded-full border-2 bg-background",
                undo ? "border-warning text-warning" : "border-foreground/60",
              )}
            >
              {undo ? <Undo2Icon className="size-3" /> : <span className="size-1.5 rounded-full bg-foreground/60" />}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
              <p className="text-foreground">
                {undo && <span className="font-semibold text-warning">Devolución: </span>}
                {label(event.from_status)} → {label(event.to_status)}
              </p>
              <p className="flex flex-wrap justify-between gap-x-3 text-muted-foreground">
                <span>{event.username ?? "Sin usuario"}</span>
                <time dateTime={event.created_at} className="tabular-nums">
                  {formatDateTime(event.created_at)}
                </time>
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
