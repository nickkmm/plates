import { cn } from "cn";
import type { ReactNode } from "react";
import { Plate } from "@/components/plate";
import type { CaseOrder, CasePlate } from "@/features/duplicates/cases";
import { formatDate, formatNumber } from "@/lib/format";

function PlateLine({ plate, marked }: { plate: CasePlate; marked: boolean }) {
  return (
    <li data-marked={marked} className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5", marked && "bg-warning-tint")}>
      <span className="flex min-w-24 items-center gap-1.5">
        {plate.plate_number ? <Plate number={plate.plate_number} type={plate.plate_type} /> : <span className="text-muted-foreground">Sin número</span>}
        {plate.plate_to && (
          <>
            a <Plate number={plate.plate_to} type={plate.plate_type} />
          </>
        )}
      </span>
      <span className="min-w-0 flex-1 basis-40 break-words">{plate.plate_type}</span>
      <span className="break-words">{plate.city || "Sin ciudad"}</span>
      <span className="tabular-nums">Cantidad {formatNumber(plate.quantity)}</span>
      {plate.is_voided && <span className="font-medium text-danger">Anulada</span>}
    </li>
  );
}

type CaseOrderCardProps = { order: CaseOrder; markedPlate: number | null; actions?: ReactNode; children?: ReactNode };

export function CaseOrderCard({ order, markedPlate, actions, children }: CaseOrderCardProps) {
  return (
    <section aria-label={`Pedido ${order.order_number} de ${order.customer}`} className="flex flex-col gap-4 rounded-lg border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-base font-semibold break-words text-foreground">Pedido {order.order_number}</h3>
          <p className="break-words text-muted-foreground">
            {order.customer}, {formatDate(order.order_date)}
          </p>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {order.plates.length > 0 ? (
        <ul aria-label="Placas del pedido" className="divide-y overflow-hidden rounded-lg border">
          {order.plates.map((plate) => (
            <PlateLine key={plate.id} plate={plate} marked={plate.id === markedPlate} />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">Este pedido no tiene placas.</p>
      )}
      {children}
    </section>
  );
}
