import { SkeletonTableRows } from "@/components/skeleton-variants";
import { Skeleton } from "@/components/ui/skeleton";

// The report loading: the KPI cards and one day's table, at their real sizes.
export function CashSummarySkeleton() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Cargando el cuadre</span>
      <div aria-hidden="true" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <Skeleton className="col-span-2 h-[5.25rem]" />
        <Skeleton className="h-[4.5rem]" />
        <Skeleton className="h-[4.5rem]" />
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
