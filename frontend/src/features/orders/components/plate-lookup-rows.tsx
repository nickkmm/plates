import { Plate } from "@/components/plate";
import { StatusBadge } from "@/components/status-badge";
import { TableCell, TableRow } from "@/components/ui/table";
import type { PlateLookup } from "@/features/orders/schemas";
import { PRODUCTION_STATUS_LABELS, STATUS_TONES } from "@/features/production";
import { formatDate } from "@/lib/format";

type PlateLookupRowsProps = { item: PlateLookup; onOpenOrder: (orderId: number) => void };

// One plate of the file: a row per order that holds it (the order, its date
// and its customer, each on a line of its own) with its production badge, or one row saying "Sin pedido". The API
// gives no plate type, so the plate is drawn in the neutral style. A row is
// at least 44 px tall, the hit area of its order button.
export function PlateLookupRows({ item, onOpenOrder }: PlateLookupRowsProps) {
  const plate = (
    <th scope="rowgroup" rowSpan={Math.max(item.orders.length, 1)} className="px-2 py-3 text-left align-top font-normal">
      <Plate number={item.plate_number} type="" />
    </th>
  );

  return (
    <tbody className="border-b last:border-0">
      {item.orders.length === 0 ? (
        <TableRow className="border-0 hover:bg-transparent">
          {plate}
          <TableCell className="py-3 align-top text-muted-foreground">Sin pedido</TableCell>
          <TableCell className="py-3" />
        </TableRow>
      ) : (
        item.orders.map((order, index) => (
          <TableRow key={order.id} className="border-0 hover:bg-transparent">
            {index === 0 && plate}
            <TableCell className="py-3 align-top whitespace-normal">
              <div className="flex flex-col items-start gap-0.5">
                <button
                  type="button"
                  onClick={() => onOpenOrder(order.id)}
                  className="relative rounded-sm font-semibold whitespace-nowrap text-info underline-offset-4 outline-none after:absolute after:-inset-x-2 after:-inset-y-3 after:content-[''] hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  Pedido {order.order_number}
                </button>
                <span className="text-muted-foreground tabular-nums">{formatDate(order.order_date)}</span>
                <span className="break-words text-muted-foreground">{order.customer}</span>
              </div>
            </TableCell>
            <TableCell className="py-3 pr-4 align-top whitespace-normal">
              <StatusBadge
                wrap
                tone={STATUS_TONES[order.production_status] ?? "neutral"}
                label={PRODUCTION_STATUS_LABELS[order.production_status] ?? order.production_status}
              />
            </TableCell>
          </TableRow>
        ))
      )}
    </tbody>
  );
}
