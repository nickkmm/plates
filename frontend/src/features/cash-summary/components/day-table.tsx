import { useId } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CashSummaryDay } from "@/features/cash-summary/schemas";
import { formatCurrency, formatDate } from "@/lib/format";

// One day of the cash summary: a row per payment method and the day's
// subtotal. Below sm, Cantidad is hidden so Forma de pago, Placas and Total
// fit a phone without a sideways scroll.
export function DayTable({ day }: { day: CashSummaryDay }) {
  const headingId = useId();
  const date = formatDate(day.order_date);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 id={headingId} className="text-base font-semibold text-foreground tabular-nums">
        {date}
      </h2>
      <div className="overflow-hidden rounded-lg border bg-card">
        <Table aria-labelledby={headingId} className="table-fixed">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-2/5 px-3">Forma de pago</TableHead>
              <TableHead className="w-1/5 px-3 text-right">Placas</TableHead>
              <TableHead className="hidden w-1/5 px-3 text-right sm:table-cell">Cantidad</TableHead>
              <TableHead className="w-2/5 px-3 text-right sm:w-1/5">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {day.rows.map((row) => (
              <TableRow key={row.payment_method}>
                <TableCell className="h-11 px-3 break-words whitespace-normal">{row.payment_method}</TableCell>
                <TableCell className="px-3 text-right tabular-nums">{row.plate_count}</TableCell>
                <TableCell className="hidden px-3 text-right tabular-nums sm:table-cell">{row.quantity}</TableCell>
                <TableCell className="px-3 text-right tabular-nums">{formatCurrency(row.total)}</TableCell>
              </TableRow>
            ))}
            <TableRow className="bg-muted/50 font-semibold hover:bg-muted/50">
              <TableCell colSpan={2} className="h-11 px-3">
                Subtotal
              </TableCell>
              <TableCell className="hidden sm:table-cell" />
              <TableCell className="px-3 text-right tabular-nums">{formatCurrency(day.subtotal)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
