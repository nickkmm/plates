import { Skeleton } from "@/components/ui/skeleton";

// The board loading: four column frames with a few card shapes, announced
// once as loading.
export function BoardSkeleton({ label = "Cargando pedidos" }: { label?: string }) {
  return (
    <div role="status" className="relative -mx-4 flex gap-3 overflow-hidden px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
      <span className="sr-only">{label}</span>
      {[3, 2, 2, 1].map((cards, column) => (
        <div
          key={column}
          aria-hidden="true"
          className="flex w-[85vw] max-w-80 shrink-0 flex-col gap-3 rounded-xl border bg-muted/40 p-3 sm:w-72 lg:w-auto lg:max-w-none lg:min-w-0 lg:flex-1"
        >
          <Skeleton className="h-5 w-32" />
          {Array.from({ length: cards }, (_, card) => (
            <Skeleton key={card} className="h-28 w-full rounded-lg" />
          ))}
        </div>
      ))}
    </div>
  );
}
