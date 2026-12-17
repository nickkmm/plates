import type { UseQueryResult } from "@tanstack/react-query";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { CashSummaryReport } from "@/features/cash-summary/components/cash-summary-report";
import { CashSummarySkeleton } from "@/features/cash-summary/components/cash-summary-skeleton";
import type { CashSummary } from "@/features/cash-summary/schemas";

type CashSummaryContentProps = {
  query: UseQueryResult<CashSummary>;
  onChangeRange: () => void;
};

// Under the range controls: the skeleton, the report, or the load error with
// Reintentar. The view handles a 400 (its banner) and a 403.
export function CashSummaryContent({ query, onChangeRange }: CashSummaryContentProps) {
  if (query.error) {
    return (
      <div className="rounded-lg border bg-card">
        <EmptyState
          message={`No pudimos cargar el cuadre. ${query.error.message}`}
          action={
            <Button variant="ghost" onClick={() => void query.refetch()}>
              Reintentar
            </Button>
          }
        />
      </div>
    );
  }
  if (!query.data) return <CashSummarySkeleton />;
  return <CashSummaryReport summary={query.data} onChangeRange={onChangeRange} />;
}
