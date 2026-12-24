import { CustomerStateBadge } from "@/features/portal/components/customer-state-badge";
import { PedidoSummaryCard } from "@/features/portal/components/pedido-summary-card";
import { ReturnNote } from "@/features/portal/components/return-note";
import { ReturnedEditor } from "@/features/portal/components/returned-editor";
import { SentLinesCard } from "@/features/portal/components/sent-lines-card";
import { SUBMIT_BAR_SPACE } from "@/features/portal/components/submit-bar";
import { type PortalPedidoDetail, RETURNED } from "@/features/portal/schemas";
import { cn } from "@/lib/utils";

export function SentPedidoDetail({ pedido }: { pedido: PortalPedidoDetail }) {
  const returned = pedido.state.code === RETURNED;

  return (
    <article
      aria-labelledby="sent-pedido-title"
      className={cn("flex flex-col gap-6", returned && pedido.lines.length > 0 && SUBMIT_BAR_SPACE)}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h1 id="sent-pedido-title" className="text-2xl leading-tight font-semibold">
          Pedido {pedido.number}
        </h1>
        <CustomerStateBadge state={pedido.state} />
      </header>
      {returned ? (
        <>
          <ReturnNote note={pedido.return_note} />
          <ReturnedEditor key={pedido.id} pedido={pedido} />
          <PedidoSummaryCard pedido={pedido} />
        </>
      ) : (
        <>
          <PedidoSummaryCard pedido={pedido} />
          <SentLinesCard lines={pedido.lines} />
        </>
      )}
    </article>
  );
}
