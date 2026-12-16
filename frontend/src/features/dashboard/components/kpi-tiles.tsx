import { cn } from "cn";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { BlockLink } from "@/features/dashboard/components/block-link";
import type { Kpis } from "@/features/dashboard/schemas";
import { counted, ordersDifferenceText } from "@/features/dashboard/texts";
import { productionUrl } from "@/features/production";
import { formatCurrency, formatNumber } from "@/lib/format";

const GRID = "grid grid-cols-2 gap-3 sm:gap-4 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none";

type KpiTileProps = { label: string; value: string; danger?: boolean; children: ReactNode };

function KpiTile({ label, value, danger = false, children }: KpiTileProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg border bg-card px-4 pt-4 pb-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn("text-xl font-semibold break-words tabular-nums sm:text-2xl", danger && "text-danger")}>{value}</dd>
      <dd className="flex min-h-11 items-center text-sm text-muted-foreground">{children}</dd>
    </div>
  );
}

/** Today's figures; each tile shows only when the API sent it. */
export function KpiTiles({ kpis }: { kpis: Kpis }) {
  const { orders_today, plates_to_deliver, overdue_deliveries, cash_today } = kpis;
  return (
    <dl className={GRID}>
      {orders_today && (
        <KpiTile label="Pedidos hoy" value={formatNumber(orders_today.count)}>
          {ordersDifferenceText(orders_today.difference)}
        </KpiTile>
      )}
      {plates_to_deliver && (
        <KpiTile label="Placas por entregar" value={formatNumber(plates_to_deliver.plates)}>
          En {counted(plates_to_deliver.orders, "pedido", "pedidos")}
        </KpiTile>
      )}
      {overdue_deliveries && (
        <KpiTile
          label="Entregas vencidas"
          value={formatNumber(overdue_deliveries.count)}
          danger={overdue_deliveries.count > 0}
        >
          {overdue_deliveries.count > 0 ? (
            <BlockLink href={productionUrl("/production", { overdue: true })}>Ver vencidas</BlockLink>
          ) : (
            "Sin entregas vencidas"
          )}
        </KpiTile>
      )}
      {cash_today && (
        <KpiTile label="Caja de hoy" value={formatCurrency(cash_today.total)}>
          {counted(cash_today.orders, "pedido", "pedidos")}
        </KpiTile>
      )}
    </dl>
  );
}

export function KpiTilesSkeleton({ count }: { count: number }) {
  return (
    <div role="status" className={GRID}>
      <span className="sr-only">Cargando indicadores</span>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} aria-hidden="true" className="flex h-32 flex-col justify-between rounded-lg border bg-card p-4">
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-7 w-2/5" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ))}
    </div>
  );
}
