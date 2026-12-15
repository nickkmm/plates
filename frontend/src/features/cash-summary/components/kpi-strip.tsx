import { KpiCard } from "@/features/cash-summary/components/kpi-card";
import { TOTAL_HELP, type PaymentMethodTotal } from "@/features/cash-summary/schemas";

type KpiStripProps = {
  total: number;
  /** In the API's order; only the methods present in the range. */
  totalsByPaymentMethod: PaymentMethodTotal[];
};

// The range total, then one card per payment method as stored. The cards
// wrap into a grid on narrow screens.
export function KpiStrip({ total, totalsByPaymentMethod }: KpiStripProps) {
  return (
    <section aria-label="Totales" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      <KpiCard label="Total" value={total} help={TOTAL_HELP} emphasis />
      {totalsByPaymentMethod.map((entry) => (
        <KpiCard key={entry.payment_method} label={entry.payment_method} value={entry.total} />
      ))}
    </section>
  );
}
