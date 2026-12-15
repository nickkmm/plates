import { SkeletonTableRows } from "@/components/skeleton-variants";
import { Skeleton } from "@/components/ui/skeleton";

// The report loading: the KPI cards and one day's table, at their real sizes.
export function CashSummarySkeleton() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Cargando el cuadre</span>
      <div aria-hidden="true" className="flex flex-col gap-3">
        <Skeleton className="h-[5.25rem]" />
        <div className="flex flex-wrap gap-3">
          <Skeleton className="h-[4.5rem] min-w-40 flex-1" />
          <Skeleton className="h-[4.5rem] min-w-40 flex-1" />
        </div>
      </div>
      <div aria-hidden="true" className="flex flex-col gap-2">
        <Skeleton className="h-6 w-28" />
        <div className="overflow-hidden rounded-lg border bg-card">
          <table className="w-full">
            <tbody>
              <SkeletonTableRows rows={4} columns={4} />
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
