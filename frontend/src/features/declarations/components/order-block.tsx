import { buttonVariants } from "@/components/ui/button";
import type { Declaration } from "@/features/declarations/schemas";
import { PRODUCTION_STATUS_LABELS } from "@/features/production";
import { AppLink } from "@/features/shell";

const LINK =
  "rounded-sm font-medium underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring";

// The order side of the declaration: Crear pedido once it is ready, what is
// missing while it waits for the notarized copy, and the order that
// attended it. Crear pedido is Flask's, so it loads the page.
export function OrderBlock({ declaration }: { declaration: Declaration }) {
  const order = declaration.attended_order;
  if (order) {
    return (
      <div className="flex flex-col gap-1 rounded-lg border border-info bg-info-tint p-4 text-sm text-foreground">
        <p>
          Atendida por el pedido{" "}
          <AppLink href={`/orders?order=${order.id}`} className={LINK}>
            {order.order_number}
          </AppLink>
        </p>
        <p className="text-muted-foreground">
          Estado en producción: {PRODUCTION_STATUS_LABELS[order.production_status] ?? order.production_status}
        </p>
      </div>
    );
  }
  if (declaration.stage === "ready") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success bg-success-tint p-4">
        <p className="text-sm text-foreground">Declaración aprobada. Falta registrar el pedido de las placas declaradas.</p>
        <a href={`/ingest?declaration_id=${declaration.id}`} className={buttonVariants({ variant: "primary" })}>
          Crear pedido
        </a>
      </div>
    );
  }
  if (declaration.stage === "awaiting_notarization") {
    return (
      <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
        El pedido se podrá crear cuando el cliente entregue la declaración autenticada y se marque como recibida.
      </p>
    );
  }
  return null;
}
