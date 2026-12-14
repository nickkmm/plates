import { Skeleton } from "@/components/ui/skeleton";
import { BoardSkeleton } from "@/features/production";

// The production board loading: its header, filter bar and four columns.
export default function ProductionLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div aria-hidden="true" className="flex flex-wrap items-start justify-between gap-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-11 w-64" />
      </div>
      <div aria-hidden="true" className="flex flex-wrap gap-3">
        <Skeleton className="h-11 w-full sm:w-72" />
        <Skeleton className="h-11 w-28" />
      </div>
      <BoardSkeleton label="Cargando el tablero" />
    </div>
  );
}
