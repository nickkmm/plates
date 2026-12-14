import { SkeletonTableRows } from "@/components/skeleton-variants";
import { Skeleton } from "@/components/ui/skeleton";

// The roles screen loading: its header and table rows.
export default function RolesLoading() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Cargando roles</span>
      <Skeleton aria-hidden="true" className="h-8 w-56" />
      <div aria-hidden="true" className="overflow-hidden rounded-lg border bg-card">
        <table className="w-full">
          <tbody>
            <SkeletonTableRows rows={5} columns={3} />
          </tbody>
        </table>
      </div>
    </div>
  );
}
