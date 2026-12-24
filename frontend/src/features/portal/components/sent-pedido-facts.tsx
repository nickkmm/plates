import { type PortalPedidoDetail, plateCount, platesLabel } from "@/features/portal/schemas";
import { formatDate } from "@/lib/format";

export function SentPedidoFacts({ pedido }: { pedido: PortalPedidoDetail }) {
  const facts = [
    ["Enviado", formatDate(pedido.submitted_at)],
    ["Forma de pago", pedido.payment_method],
    ["Total", platesLabel(plateCount(pedido.lines))],
    ...(pedido.state.order_number ? [["N.º de pedido", pedido.state.order_number]] : []),
  ];

  return (
    <dl className="flex flex-col gap-3 text-sm">
      {facts.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 text-right font-medium break-words tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
