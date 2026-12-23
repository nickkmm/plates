import { cn } from "cn";
import { StatusBadge } from "@/components/status-badge";
import { ProductionSign } from "@/features/production/components/production-sign";
import { isProductionStatus, PRODUCTION_STATUS_LABELS, PRODUCTION_STATUSES, type ProductionStatus } from "@/features/production/schemas";

const DONE_DOT_COLORS: Record<ProductionStatus, string> = {
  pending: "bg-gray-500",
  in_progress: "bg-info",
  ready: "bg-warning",
  delivered: "bg-success",
};

export function ProductionProgress({ status }: { status: string }) {
  if (!isProductionStatus(status)) return <StatusBadge tone="neutral" label={status} />;
  const current = PRODUCTION_STATUSES.indexOf(status);
  return (
    <span data-status={status} className="inline-flex max-w-full items-center gap-2.5 text-sm font-medium">
      <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-1.25">
        {PRODUCTION_STATUSES.map((step, index) =>
          index === current ? (
            <ProductionSign key={step} status={status} />
          ) : (
            <span
              key={step}
              className={cn("size-1.5 rounded-full", index < current ? DONE_DOT_COLORS[status] : "bg-gray-500/40")}
            />
          ),
        )}
      </span>
      <span className={cn("min-w-0 break-words", status === "delivered" ? "text-muted-foreground" : "text-foreground")}>
        {PRODUCTION_STATUS_LABELS[status]}
      </span>
      <span className="sr-only">{`, paso ${current + 1} de ${PRODUCTION_STATUSES.length}`}</span>
    </span>
  );
}
