import { PanelSection } from "@/features/orders/components/panel-section";
import { eventText, type OrderEvent } from "@/features/orders/schemas";
import { PRODUCTION_STATUS_LABELS, productionUrl } from "@/features/production";
import { AppLink } from "@/features/shell";
import { formatDateTime } from "@/lib/format";

type OrderTimelineProps = {
  orderId: number;
  /** Oldest first, as the API sends them. */
  events: OrderEvent[];
  /** Links the order's panel on /production, which needs production.view. */
  canViewProduction: boolean;
};

// The order's status changes as a vertical timeline, oldest first.
export function OrderTimeline({ orderId, events, canViewProduction }: OrderTimelineProps) {
  return (
    <PanelSection title="Producción">
      {events.length > 0 ? (
        <ol className="flex flex-col">
          {events.map((event, index) => (
            <li key={index} className="relative flex gap-3 pb-4 last:pb-0">
              {/* The line down to the next entry. */}
              {index < events.length - 1 && <span aria-hidden="true" className="absolute top-3 bottom-0 left-[5px] w-px bg-border" />}
              <span aria-hidden="true" className="relative mt-1.5 size-[11px] shrink-0 rounded-full border-2 border-foreground bg-card" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-sm text-foreground">{eventText(event, PRODUCTION_STATUS_LABELS)}</p>
                <p className="text-sm text-muted-foreground">
                  {event.username ?? "Usuario desconocido"},{" "}
                  <time dateTime={event.created_at}>{formatDateTime(event.created_at)}</time>
                </p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">Este pedido todavía no tiene cambios de estado.</p>
      )}
      {canViewProduction && (
        <AppLink
          href={productionUrl("/production", { order: orderId })}
          className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-info underline underline-offset-4"
        >
          Ver en Producción
        </AppLink>
      )}
    </PanelSection>
  );
}
