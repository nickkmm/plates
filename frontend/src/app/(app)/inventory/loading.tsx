import { SkeletonTableRows } from "@/components/skeleton-variants";
import { Skeleton } from "@/components/ui/skeleton";

// The inventory screen loading: its header, the four stock cards and the
// recent Alistamientos.
export default function InventoryLoading() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Cargando inventario</span>
      <div aria-hidden="true" className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-11 w-52 rounded-full" />
      </div>
      <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-64 w-full rounded-lg" />
        ))}
      </div>
      <Skeleton aria-hidden="true" className="h-6 w-56" />
      <div aria-hidden="true" className="overflow-hidden rounded-lg border bg-card">
        <table className="w-full">
          <tbody>
            <SkeletonTableRows rows={5} columns={5} />
          </tbody>
        </table>
      </div>
    </div>
  );
}
