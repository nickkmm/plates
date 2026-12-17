import { StatusBadge } from "@/components/status-badge";
import type { ProductionCounts as Counts } from "@/features/dashboard/schemas";
import { PRODUCTION_STATUS_LABELS, productionUrl, STATUS_TONES } from "@/features/production";
import { AppLink } from "@/features/shell";
import { formatNumber } from "@/lib/format";

/** The orders in each step, each linking to the board with only that step. */
export function ProductionCounts({ counts }: { counts: Counts }) {
  const steps = [
    { status: "pending", label: PRODUCTION_STATUS_LABELS.pending, count: counts.pending },
    { status: "in_progress", label: PRODUCTION_STATUS_LABELS.in_progress, count: counts.in_progress },
    { status: "ready", label: PRODUCTION_STATUS_LABELS.ready, count: counts.ready },
    { status: "delivered", label: "Entregadas hoy", count: counts.delivered_today },
  ] as const;
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {steps.map(({ status, label, count }) => (
        <li key={status}>
          <AppLink
            href={productionUrl("/production", { status })}
            className="flex min-h-12 items-center justify-between gap-3 rounded-md border px-3 py-2 outline-none hover:bg-muted focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-ring"
          >
            <StatusBadge tone={STATUS_TONES[status]} label={label} />
            <span className="text-xl font-semibold tabular-nums">{formatNumber(count)}</span>
          </AppLink>
        </li>
      ))}
    </ul>
  );
}
