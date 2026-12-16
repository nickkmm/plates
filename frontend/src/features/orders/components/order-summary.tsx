import { Plate } from "@/components/plate";
import type { DraftLine } from "@/features/orders/draft-schema";
import { LINE_TYPE_LABELS } from "@/features/orders/line-rules";
import { plateCountText } from "@/features/orders/schemas";
import { type DraftTotals, lineAmount, parseQuantity, type Tariffs } from "@/features/orders/totals";
import { formatCurrency } from "@/lib/format";

type OrderSummaryProps = {
  /** The customer's name, or "" while there is none. */
  customer: string;
  paymentMethod: string;
  lines: readonly DraftLine[];
  tariffs: Tariffs;
  totals: DraftTotals;
};

// A list longer than this scrolls inside the sticky summary, so the total and
// the save button stay on screen; only then is it a stop for the keyboard.
const SCROLL_FROM = 6;

function LineName({ line }: { line: DraftLine }) {
  if (!line.plate_number.trim()) {
    return (
      <span className="min-w-0">
        {line.line_type === "placa" ? "Placa sin número" : LINE_TYPE_LABELS[line.line_type]}
        <span className="block truncate text-xs text-muted-foreground">{line.plate_type}</span>
      </span>
    );
  }
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
      <Plate number={line.plate_number} type={line.plate_type} />
      {line.plate_to.trim() && (
        <>
          a <Plate number={line.plate_to} type={line.plate_type} />
        </>
      )}
      {line.line_type === "placa_anulada" && <span className="text-xs text-muted-foreground">Anulada</span>}
    </span>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words text-foreground">{value}</dd>
    </div>
  );
}

function unpricedText(count: number): string {
  return count === 1 ? "1 línea sin precio no está en el total." : `${count} líneas sin precio no están en el total.`;
}

// What is about to be saved: who, what and how much.
export function OrderSummary({ customer, paymentMethod, lines, tariffs, totals }: OrderSummaryProps) {
  const scrolls = lines.length >= SCROLL_FROM;
  return (
    <div className="flex flex-col gap-4 text-sm">
      <dl className="flex flex-col gap-2">
        <Row label="Cliente" value={customer || "Sin elegir"} />
        <Row label="Forma de pago" value={paymentMethod || "Sin elegir"} />
      </dl>
      <ul
        aria-label="Líneas del pedido"
        tabIndex={scrolls ? 0 : undefined}
        className="divide-y border-y outline-none focus-visible:outline-3 focus-visible:outline-ring xl:max-h-[max(8rem,calc(100dvh-30rem))] xl:overflow-y-auto"
      >
        {lines.map((line) => {
          const amount = lineAmount(line, tariffs);
          return (
            <li key={line.id} className="flex items-center justify-between gap-3 py-2">
              <LineName line={line} />
              <span className="shrink-0 text-right tabular-nums">
                {amount === null ? "Sin cobro" : formatCurrency(amount)}
                <span className="block text-xs text-muted-foreground">
                  {plateCountText(parseQuantity(line.quantity) ?? 0)}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-4">
          <span className="font-semibold text-foreground">Total</span>
          <span className="text-2xl font-semibold text-foreground tabular-nums">{formatCurrency(totals.total)}</span>
        </div>
        <p className="text-right text-muted-foreground">{plateCountText(totals.plateCount)}</p>
        {totals.unpricedLines > 0 && <p className="text-warning">{unpricedText(totals.unpricedLines)}</p>}
      </div>
    </div>
  );
}
