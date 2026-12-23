import { cn } from "cn";
import type { ProductionCounts as Counts } from "@/features/dashboard/schemas";
import { PRODUCTION_STATUS_LABELS, ProductionSign, productionUrl } from "@/features/production";
import { AppLink } from "@/features/shell";
import { formatNumber } from "@/lib/format";

export function ProductionCounts({ counts }: { counts: Counts }) {
  const steps = [
    { status: "pending", label: PRODUCTION_STATUS_LABELS.pending, count: counts.pending },
    { status: "in_progress", label: PRODUCTION_STATUS_LABELS.in_progress, count: counts.in_progress },
    { status: "ready", label: PRODUCTION_STATUS_LABELS.ready, count: counts.ready },
    { status: "delivered", label: "Entregadas hoy", count: counts.delivered_today },
  ] as const;
  return (
    <ol className="-mx-2 grid grid-cols-4">
      {steps.map(({ status, label, count }) => (
        <li key={status} className="group relative">
          <AppLink
            href={productionUrl("/production", { status })}
            className="flex h-full flex-col rounded-md p-2 outline-none hover:bg-muted focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-ring"
          >
            <ProductionSign status={status} className="size-6" />
            <span
              className={cn("mt-2 text-3xl leading-tight font-semibold tabular-nums", count === 0 && "text-muted-foreground")}
            >
              {formatNumber(count)}
            </span>
            <span className="mt-1 text-sm leading-snug text-muted-foreground">{label}</span>
          </AppLink>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-[19px] right-0 left-10 h-0.5 bg-gray-500/40 group-last:hidden"
          />
        </li>
      ))}
    </ol>
  );
}
