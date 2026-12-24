import { CardPhotoThumbnails } from "@/components/card-photo-thumbnails";
import { Plate } from "@/components/plate";
import { LineWarnings } from "@/features/customer-pedidos/components/line-warnings";
import { type CustomerPedidoLine, plateCountText } from "@/features/customer-pedidos/schemas";
import { formatCurrency } from "@/lib/format";

type PedidoLineItemProps = { line: CustomerPedidoLine; canOpenOrders: boolean };

export function PedidoLineItem({ line, canOpenOrders }: PedidoLineItemProps) {
  const { plate_type: type, unit_price: price, estimated_value: value } = line;
  return (
    <li className="flex flex-col gap-2 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="flex flex-wrap items-center gap-2">
            {line.plate_number ? <Plate number={line.plate_number} type={type} /> : "Sin placa"}
            {line.plate_to && (
              <>
                a <Plate number={line.plate_to} type={type} />
              </>
            )}
          </span>
          <span className="text-muted-foreground">{[type, line.city].filter(Boolean).join(", ") || "Sin tipo"}</span>
        </div>
        <div className="ml-auto flex flex-col items-end gap-1 tabular-nums">
          <span className="font-medium text-foreground">{value === null ? "Sin tarifa" : formatCurrency(value)}</span>
          <span className="text-muted-foreground">
            {plateCountText(line.quantity)}
            {price !== null && ` a ${formatCurrency(price)}`}
          </span>
        </div>
      </div>
      <CardPhotoThumbnails photos={line.photos} plate={line.plate_number} />
      <LineWarnings line={line} canOpenOrders={canOpenOrders} />
    </li>
  );
}
