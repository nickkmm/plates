import { SkeletonTableRows } from "@/components/skeleton-variants";
import { Skeleton } from "@/components/ui/skeleton";

// The orders screen loading: its header, toolbar and table rows.
export default function OrdersLoading() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Cargando pedidos</span>
      <Skeleton aria-hidden="true" className="h-8 w-40" />
      <div aria-hidden="true" className="flex flex-wrap gap-3">
        <Skeleton className="h-11 w-full sm:w-72" />
        <Skeleton className="h-11 w-28" />
        <Skeleton className="h-11 w-44" />
      </div>
      <div aria-hidden="true" className="overflow-hidden rounded-lg border bg-card">
        <table className="w-full">
          <tbody>
            <SkeletonTableRows rows={8} columns={8} />
          </tbody>
        </table>
      </div>
    </div>
  );
}
