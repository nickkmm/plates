import { PedidoLineItem } from "@/features/customer-pedidos/components/pedido-line-item";
import { type CustomerPedido, lineCountText } from "@/features/customer-pedidos/schemas";
import { formatCurrency } from "@/lib/format";

type PedidoLinesProps = { pedido: CustomerPedido; canOpenOrders: boolean };

export function PedidoLines({ pedido, canOpenOrders }: PedidoLinesProps) {
  return (
    <section aria-label="Placas" className="overflow-hidden rounded-lg border bg-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b px-4 py-3">
        <h3 className="text-base font-semibold text-foreground">Placas</h3>
        <span className="text-sm text-muted-foreground">{lineCountText(pedido.lines.length)}</span>
      </div>
      <ul className="divide-y">
        {pedido.lines.map((line) => (
          <PedidoLineItem key={line.id} line={line} canOpenOrders={canOpenOrders} />
        ))}
      </ul>
      <div className="flex flex-col gap-1 border-t bg-muted px-4 py-3">
        <p className="flex flex-wrap items-baseline justify-between gap-2 font-semibold text-foreground">
          <span>Valor estimado</span>
          <span className="text-lg tabular-nums">{formatCurrency(pedido.estimated_total)}</span>
        </p>
        {pedido.missing_tariff && (
          <p className="text-sm text-foreground">No incluye las líneas sin tarifa.</p>
        )}
      </div>
    </section>
  );
}
