import { SkeletonBlock } from "@/components/skeleton-variants";
import { Skeleton } from "@/components/ui/skeleton";
import { DeclarationListSkeleton } from "@/features/declarations";

// The declarations review loading: its header, the tabs, the filters and
// the split pane.
export default function DeclarationsLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div aria-hidden="true" className="flex flex-col gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div aria-hidden="true" className="flex flex-col gap-3">
        <Skeleton className="h-11 w-full max-w-3xl" />
        <Skeleton className="h-11 w-full sm:w-96" />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
        <DeclarationListSkeleton />
        <SkeletonBlock label="Cargando la declaración" className="hidden lg:flex" />
      </div>
    </div>
  );
}
