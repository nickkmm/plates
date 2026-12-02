import { SkeletonBlock } from "@/components/skeleton-variants";
import { Skeleton } from "@/components/ui/skeleton";

// The shell while the session loads: no navigation yet, only its shape. The
// content block is the one region announced as loading.
export function ShellSkeleton() {
  return (
    <>
      <div aria-hidden="true" className="hidden w-64 shrink-0 flex-col gap-3 border-r bg-sidebar p-3 lg:flex">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-9 w-full" />
        ))}
      </div>
      <div className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <SkeletonBlock />
      </div>
    </>
  );
}
