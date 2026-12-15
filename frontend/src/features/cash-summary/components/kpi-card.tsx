import { cn } from "cn";
import { InfoIcon } from "lucide-react";
import { useId } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCurrency } from "@/lib/format";

type KpiCardProps = {
  label: string;
  /** Whole pesos. */
  value: number;
  /** One line of help in a tooltip next to the label. */
  help?: string;
  /** The range total: on its own row, with a larger figure. */
  emphasis?: boolean;
};

// One figure of the cash summary: its label on top, the amount in COP under it.
export function KpiCard({ label, value, help, emphasis = false }: KpiCardProps) {
  const labelId = useId();
  return (
    <article
      aria-labelledby={labelId}
      className={cn(
        "flex flex-col gap-2 rounded-lg border bg-card p-4",
        emphasis ? "border-l-4 border-l-primary" : "min-w-40 flex-1",
      )}
    >
      <div className="flex min-h-5 items-center gap-1">
        <h2 id={labelId} className="text-sm font-medium break-words text-muted-foreground">
          {label}
        </h2>
        {help && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={help}
                  className="relative inline-flex size-5 items-center justify-center rounded-full text-muted-foreground outline-none after:absolute after:-inset-3 after:content-[''] hover:text-foreground focus-visible:outline-3 focus-visible:outline-ring"
                >
                  <InfoIcon aria-hidden="true" className="size-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent>{help}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
      <p
        className={cn(
          "leading-none font-semibold whitespace-nowrap text-foreground tabular-nums",
          emphasis ? "text-3xl" : "text-xl",
        )}
      >
        {formatCurrency(value)}
      </p>
    </article>
  );
}
