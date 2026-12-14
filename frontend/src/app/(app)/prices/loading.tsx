import { SkeletonTableRows } from "@/components/skeleton-variants";
import { Skeleton } from "@/components/ui/skeleton";

// The prices screen loading: its header and the seven plate types' rows.
export default function PricesLoading() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Cargando precios</span>
      <div aria-hidden="true" className="flex flex-col gap-2">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-4 w-full max-w-md" />
      </div>
      <div aria-hidden="true" className="overflow-hidden rounded-lg border bg-card">
        <table className="w-full">
          <tbody>
            <SkeletonTableRows rows={7} columns={4} />
          </tbody>
        </table>
      </div>
    </div>
  );
}
