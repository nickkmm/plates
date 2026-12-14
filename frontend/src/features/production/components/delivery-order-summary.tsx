import { Plate } from "@/components/plate";
import type { ProductionOrder } from "@/features/production/schemas";

export type DeliveryOrder = Pick<ProductionOrder, "order_number" | "customer" | "plates">;

// The order being handed over: its number, the customer and the plates
// (voided ones are not handed over, so they are left out).
export function DeliveryOrderSummary({ order }: { order: DeliveryOrder }) {
  const plates = order.plates.filter((plate) => !plate.is_voided);
  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-3">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-semibold text-foreground">Pedido {order.order_number}</p>
        <p className="text-sm text-muted-foreground">{order.customer}</p>
      </div>
      {plates.length > 0 && (
        <ul aria-label="Placas" className="flex flex-wrap items-center gap-2">
          {plates.map((plate) => (
            <li key={plate.id}>
              {plate.plate_number ? (
                <Plate number={plate.plate_number} type={plate.plate_type} />
              ) : (
                <span className="text-sm text-foreground">{plate.plate_type}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
