import { cn } from "cn";
import type { BlankStock } from "@/features/dashboard/schemas";
import { formatNumber } from "@/lib/format";

/** The stock of each lámina category against its low-stock threshold. */
export function BlankStockList({ blanks }: { blanks: readonly BlankStock[] }) {
  return (
    <ul className="flex flex-col gap-4">
      {blanks.map(({ category, available, threshold }) => {
        const low = available < threshold;
        const text = `${formatNumber(available)} / ${formatNumber(threshold)}`;
        return (
          <li key={category} className="flex flex-col gap-1.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-medium">{category}</span>
              <span className={cn("tabular-nums", low ? "font-semibold text-danger" : "text-muted-foreground")}>
                {low && "Stock bajo: "}
                {text}
              </span>
            </div>
            <progress
              aria-label={`Láminas ${category}`}
              aria-valuetext={`${formatNumber(available)} de ${formatNumber(threshold)}`}
              value={Math.min(Math.max(available, 0), threshold)}
              max={threshold}
              className={cn(
                "h-2 w-full appearance-none overflow-hidden rounded-full bg-muted",
                "[&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:rounded-full",
                low
                  ? "[&::-moz-progress-bar]:bg-danger [&::-webkit-progress-value]:bg-danger"
                  : "[&::-moz-progress-bar]:bg-foreground [&::-webkit-progress-value]:bg-foreground",
              )}
            />
          </li>
        );
      })}
    </ul>
  );
}
