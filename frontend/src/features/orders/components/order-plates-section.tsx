import { OrderPlateRow } from "@/features/orders/components/order-plate-row";
import { PanelSection } from "@/features/orders/components/panel-section";
import { type Order, plateCountText } from "@/features/orders/schemas";
import { formatCurrency } from "@/lib/format";

// Every plate of the order, voided ones included, then the totals.
export function OrderPlatesSection({ order }: { order: Order }) {
  return (
    <>
      <PanelSection title="Placas">
        {order.plates.length > 0 ? (
          <ul className="flex flex-col divide-y">
            {order.plates.map((plate) => (
              <OrderPlateRow key={plate.id} plate={plate} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Este pedido no tiene placas.</p>
        )}
      </PanelSection>
      <PanelSection title="Totales">
        <div className="flex items-baseline justify-between gap-4 rounded-lg border bg-muted/40 px-3 py-2">
          <span className="text-sm text-foreground">{plateCountText(order.plate_count)}</span>
          <span className="text-base font-semibold text-foreground tabular-nums">{formatCurrency(order.total)}</span>
        </div>
      </PanelSection>
    </>
  );
}
