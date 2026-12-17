import { TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AppLink } from "@/features/shell";
import { missingPriceText, type MissingPrice } from "@/features/cash-summary/schemas";

// The plates without a price, which the total leaves out: one line and a
// popover listing their orders, each linked to its panel on /orders.
// Hidden when there are none.
export function MissingPriceNotice({ missingPrice }: { missingPrice: MissingPrice }) {
  if (missingPrice.plate_count === 0) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-warning bg-warning-tint px-3 py-2 text-sm text-foreground"
    >
      <p className="flex min-w-0 flex-1 items-start gap-2">
        <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
        <span>{missingPriceText(missingPrice.plate_count)}</span>
      </p>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="bg-card">
            Ver pedidos
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" aria-label="Pedidos con placas sin precio" className="max-h-72 w-60 overflow-y-auto p-1">
          <ul className="flex flex-col">
            {missingPrice.orders.map((order) => (
              <li key={order.id}>
                <AppLink
                  href={`/orders?order=${order.id}`}
                  className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-foreground underline-offset-4 outline-none hover:bg-muted hover:underline focus-visible:outline-3 focus-visible:outline-ring"
                >
                  Pedido {order.order_number}
                </AppLink>
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
    </div>
  );
}
