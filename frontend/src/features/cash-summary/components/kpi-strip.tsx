import { KpiCard } from "@/features/cash-summary/components/kpi-card";
import { TOTAL_HELP, type PaymentMethodTotal } from "@/features/cash-summary/schemas";

type KpiStripProps = {
  total: number;
  /** In the API's order; only the methods present in the range. */
  totalsByPaymentMethod: PaymentMethodTotal[];
};

// The range total on its own row, then one card per payment method as
// stored. The method cards share their row and wrap on narrow screens; each
// row stretches to the full width, so none is left half empty.
export function KpiStrip({ total, totalsByPaymentMethod }: KpiStripProps) {
  return (
    <section aria-label="Totales" className="flex flex-col gap-3">
      <KpiCard label="Total" value={total} help={TOTAL_HELP} emphasis />
      {totalsByPaymentMethod.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {totalsByPaymentMethod.map((entry) => (
            <KpiCard key={entry.payment_method} label={entry.payment_method} value={entry.total} />
          ))}
        </div>
      )}
    </section>
  );
}
