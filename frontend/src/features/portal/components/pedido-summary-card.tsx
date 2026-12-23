import { PedidoProgress } from "@/features/portal/components/pedido-progress";
import { SentPedidoFacts } from "@/features/portal/components/sent-pedido-facts";
import type { PortalPedidoDetail } from "@/features/portal/schemas";

export function PedidoSummaryCard({ pedido }: { pedido: PortalPedidoDetail }) {
  return (
    <section
      aria-label="Avance y datos del pedido"
      className="@container rounded-lg border border-border bg-card p-4 sm:p-5"
    >
      <div className="grid gap-6 @lg:grid-cols-2 @lg:gap-10">
        <PedidoProgress pedido={pedido} />
        <SentPedidoFacts pedido={pedido} />
      </div>
    </section>
  );
}
