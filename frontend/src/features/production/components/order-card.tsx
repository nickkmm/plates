import type { ReactNode } from "react";
import { CardPlates } from "@/features/production/components/card-plates";
import { DeclarationIndicator } from "@/features/production/components/declaration-indicator";
import { DeliveryDateBadge } from "@/features/production/components/delivery-date-badge";
import { OrderNumberLink } from "@/features/production/components/order-number-link";
import type { ProductionOrderSummary } from "@/features/production/schemas";
import { cn } from "@/lib/utils";

type OrderCardProps = {
  order: ProductionOrderSummary;
  /** Today in Bogota, YYYY-MM-DD: the delivery badge's tone. */
  today: string;
  /** "wall": larger type and plates, for the wall display. */
  size?: "default" | "wall";
  /** The drag handle, top right; none when the card can't move. */
  handle?: ReactNode;
  /** The step buttons, under the plates; none read-only. */
  actions?: ReactNode;
  /** Raised while it is the drag overlay. */
  lifted?: boolean;
  className?: string;
};

// One order on the board. Only the number is a link (it opens the order
// panel); the card itself is not, so its buttons stay separate targets. On
// the read-only wall display, where no panel opens, the number is plain text.
export function OrderCard({ order, today, size = "default", handle, actions, lifted = false, className }: OrderCardProps) {
  const wall = size === "wall";
  return (
    <article
      aria-label={`Pedido ${order.order_number}`}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-lg border bg-card p-3 text-card-foreground",
        wall && "gap-3 p-4",
        lifted && "shadow-lg ring-2 ring-ring",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          {wall ? (
            <p className="text-2xl font-semibold text-foreground tabular-nums">{order.order_number}</p>
          ) : (
            <OrderNumberLink id={order.id} orderNumber={order.order_number} className="text-base" />
          )}
          <p title={order.customer} className={cn("truncate text-muted-foreground", wall ? "text-lg" : "text-sm")}>
            {order.customer}
          </p>
        </div>
        {handle}
      </div>
      <CardPlates plates={order.plates} size={wall ? "lg" : "default"} />
      {(order.delivery_date || order.has_declaration) && (
        <div className="flex flex-wrap items-center gap-2">
          <DeliveryDateBadge date={order.delivery_date} today={today} className={cn(wall && "text-base")} />
          {order.has_declaration && <DeclarationIndicator className={cn(wall && "text-base")} />}
        </div>
      )}
      {actions}
    </article>
  );
}
