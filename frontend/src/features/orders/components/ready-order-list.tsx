import { useId } from "react";
import { SkeletonText } from "@/components/skeleton-variants";
import { Button } from "@/components/ui/button";
import { CardPlates, type ProductionOrderSummary } from "@/features/production";

type ReadyOrderListProps = {
  orders: ProductionOrderSummary[] | undefined;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onDeliver: (orderId: number) => void;
};

// The chosen customer's orders ready to deliver, each with Entregar. Renders
// nothing once loaded empty. Every button is type="button": the list sits
// inside the order form.
export function ReadyOrderList({ orders, loading, error, onRetry, onDeliver }: ReadyOrderListProps) {
  const headingId = useId();
  let body;
  if (loading) {
    body = <SkeletonText lines={2} label="Cargando pedidos listos para entregar" />;
  } else if (error) {
    body = (
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="min-w-0 flex-1 basis-48 text-muted-foreground">
          No pudimos cargar los pedidos listos para entregar.
        </p>
        <Button type="button" variant="ghost" onClick={onRetry}>
          Reintentar
        </Button>
      </div>
    );
  } else if (orders && orders.length > 0) {
    body = (
      <ul aria-labelledby={headingId} className="divide-y border-y">
        {orders.map((order) => (
          <li key={order.id} className="flex items-center justify-between gap-3 py-2">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-sm font-medium break-words text-foreground">Pedido {order.order_number}</span>
              <CardPlates plates={order.plates} />
            </div>
            <Button
              type="button"
              variant="ghost"
              aria-label={`Entregar pedido ${order.order_number}`}
              onClick={() => onDeliver(order.id)}
            >
              Entregar
            </Button>
          </li>
        ))}
      </ul>
    );
  } else {
    return null;
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 id={headingId} className="text-sm font-semibold text-foreground">
        Listos para entregar
      </h3>
      {body}
    </section>
  );
}
