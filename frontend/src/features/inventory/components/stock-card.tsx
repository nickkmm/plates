import { cn } from "cn";
import { InfoIcon, TriangleAlertIcon } from "lucide-react";
import { useId } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ConsumptionBar } from "@/features/inventory/components/consumption-bar";
import type { InventoryMaterial } from "@/features/inventory/schemas";

const WASTE_HELP = "Placas anuladas, incluidas en el consumido";

function Stat({ term, value, help }: { term: string; value: number; help?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="flex items-center gap-1 text-sm text-muted-foreground">
        {term}
        {help && (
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
        )}
      </dt>
      <dd className="text-sm font-semibold text-foreground tabular-nums">{value}</dd>
    </div>
  );
}

// One material's stock: what is left as the hero number, then what was
// prepared, consumed and wasted, and how much of it was consumed. A negative
// stock is said in words, not only in red.
export function StockCard({ material }: { material: InventoryMaterial }) {
  const titleId = useId();
  const negative = material.available < 0;

  return (
    <article aria-labelledby={titleId} className="flex flex-col gap-4 rounded-lg border bg-card p-4">
      <h2 id={titleId} className="text-sm font-semibold break-words text-foreground">
        {material.category}
      </h2>
      <div className="flex flex-col gap-1">
        <p
          className={cn(
            "text-4xl leading-none font-semibold tabular-nums",
            negative ? "text-danger" : "text-foreground",
          )}
        >
          {material.available}
        </p>
        <p className="text-sm text-muted-foreground">disponible</p>
      </div>
      {negative && (
        <p className="flex items-start gap-1.5 text-sm font-medium text-danger">
          <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Faltan alistamientos por registrar
        </p>
      )}
      <ConsumptionBar
        label={`Consumo de ${material.category}`}
        prepared={material.prepared}
        consumed={material.consumed}
      />
      <TooltipProvider>
        <dl className="flex flex-col gap-2 border-t pt-3">
          <Stat term="Alistado" value={material.prepared} />
          <Stat term="Consumido" value={material.consumed} />
          <Stat term="Desperdicio" value={material.wasted} help={WASTE_HELP} />
        </dl>
      </TooltipProvider>
    </article>
  );
}
