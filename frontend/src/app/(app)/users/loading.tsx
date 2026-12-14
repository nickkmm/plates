import { SkeletonTableRows } from "@/components/skeleton-variants";
import { Skeleton } from "@/components/ui/skeleton";

// The users screen loading: its header, filter bar and table rows.
export default function UsersLoading() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Cargando usuarios</span>
      <Skeleton aria-hidden="true" className="h-8 w-40" />
      <div aria-hidden="true" className="flex flex-wrap gap-3">
        <Skeleton className="h-11 w-full sm:w-72" />
        <Skeleton className="h-11 w-full sm:w-48" />
        <Skeleton className="h-11 w-full sm:w-40" />
      </div>
      <div aria-hidden="true" className="overflow-hidden rounded-lg border bg-card">
        <table className="w-full">
          <tbody>
            <SkeletonTableRows rows={8} columns={4} />
          </tbody>
        </table>
      </div>
    </div>
  );
}
