import { Skeleton } from "@/components/ui/skeleton";
import { CashSummarySkeleton } from "@/features/cash-summary";

// The cash summary loading: its header, the range controls, the KPI cards
// and a day's table.
export default function CashSummaryLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div aria-hidden="true" className="flex flex-wrap items-start justify-between gap-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-11 w-40 rounded-full" />
      </div>
      <div aria-hidden="true" className="flex flex-wrap gap-3">
        <Skeleton className="h-11 w-full sm:w-80" />
        <Skeleton className="h-11 w-full sm:w-64" />
      </div>
      <CashSummarySkeleton />
    </div>
  );
}
