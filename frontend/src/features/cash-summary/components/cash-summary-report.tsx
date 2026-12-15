import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { DayTable } from "@/features/cash-summary/components/day-table";
import { KpiStrip } from "@/features/cash-summary/components/kpi-strip";
import { MissingPriceNotice } from "@/features/cash-summary/components/missing-price-notice";
import type { CashSummary } from "@/features/cash-summary/schemas";

type CashSummaryReportProps = {
  summary: CashSummary;
  /** The empty state's action: back to the range controls. */
  onChangeRange: () => void;
};

// The results of a range: the missing-price notice, the KPI cards and one
// table per day, or one line when the range has no orders.
export function CashSummaryReport({ summary, onChangeRange }: CashSummaryReportProps) {
  return (
    <div className="flex flex-col gap-6">
      <MissingPriceNotice missingPrice={summary.missing_price} />
      <KpiStrip total={summary.total} totalsByPaymentMethod={summary.totals_by_payment_method} />
      {summary.days.length === 0 ? (
        <div className="rounded-lg border bg-card">
          <EmptyState
            message="Sin pedidos en estas fechas"
            action={
              <Button variant="ghost" onClick={onChangeRange}>
                Cambiar fechas
              </Button>
            }
          />
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {summary.days.map((day) => (
            <DayTable key={day.order_date} day={day} />
          ))}
        </div>
      )}
    </div>
  );
}
