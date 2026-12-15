"use client";

import { useQueryStates } from "nuqs";
import { PRODUCTION_URL_STATE, productionUrl } from "@/features/production/url-state";
import { cn } from "@/lib/utils";

// The card's N.º de pedido: a link to /production?order=<id> that keeps the
// other params. A plain click opens the order panel through the URL state,
// with no page load; a modified click (new tab) follows the href.
export function OrderNumberLink({ id, orderNumber, className }: { id: number; orderNumber: string; className?: string }) {
  const [params, setParams] = useQueryStates(PRODUCTION_URL_STATE);
  return (
    <a
      href={productionUrl("/production", { ...params, order: id })}
      aria-label={`N.º de pedido ${orderNumber}`}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        void setParams({ order: id });
      }}
      className={cn(
        "-my-2.5 inline-flex min-h-11 items-center self-start rounded-sm font-semibold text-foreground tabular-nums underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring",
        className,
      )}
    >
      {orderNumber}
    </a>
  );
}
