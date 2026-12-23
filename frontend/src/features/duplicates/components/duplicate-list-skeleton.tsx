import { Skeleton } from "@/components/ui/skeleton";

// The list loading: rows shaped like the real ones, announced once.
export function DuplicateListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" className="flex flex-col divide-y overflow-hidden rounded-lg border bg-card">
      <span className="sr-only">Cargando los casos por revisar</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} aria-hidden="true" className="flex flex-col gap-2 px-4 py-3">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ))}
    </div>
  );
}
