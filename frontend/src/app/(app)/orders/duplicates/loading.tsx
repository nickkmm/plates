import { SkeletonBlock } from "@/components/skeleton-variants";
import { Skeleton } from "@/components/ui/skeleton";
import { DuplicateListSkeleton } from "@/features/duplicates";

// The duplicates review loading: its header and the split pane.
export default function DuplicatesLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div aria-hidden="true" className="flex flex-col gap-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
        <DuplicateListSkeleton />
        <SkeletonBlock label="Cargando la placa" className="hidden lg:flex" />
      </div>
    </div>
  );
}
