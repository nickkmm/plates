import { cn } from "cn";
import { Skeleton } from "@/components/ui/skeleton";

// Loading placeholders built on the Skeleton primitive. The shapes are hidden
// from assistive tech; each region says "loading" once through a status.

export function SkeletonText({
  lines = 3,
  label = "Cargando",
  className,
}: {
  lines?: number;
  label?: string;
  className?: string;
}) {
  return (
    <div role="status" className={cn("flex flex-col gap-2", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          aria-hidden="true"
          className={cn("h-4", lines > 1 && index === lines - 1 ? "w-3/5" : "w-full")}
        />
      ))}
    </div>
  );
}

/** Rows for a table body; the table that renders them announces the loading. */
export function SkeletonTableRows({ rows = 5, columns }: { rows?: number; columns: number }) {
  return Array.from({ length: rows }, (_, row) => (
    <tr key={row} aria-hidden="true" className="border-b last:border-0">
      {Array.from({ length: columns }, (_, column) => (
        <td key={column} className="h-11 px-3 py-2">
          <Skeleton className="h-4 w-full min-w-12" />
        </td>
      ))}
    </tr>
  ));
}

/** A page or panel loading: a title, a few lines and a content block. */
export function SkeletonBlock({ label = "Cargando", className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn("flex flex-col gap-4", className)}>
      <span className="sr-only">{label}</span>
      <Skeleton aria-hidden="true" className="h-8 w-1/3" />
      <div aria-hidden="true" className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
      </div>
      <Skeleton aria-hidden="true" className="h-40 w-full" />
    </div>
  );
}
