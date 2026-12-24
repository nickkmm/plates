import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { CustomerStateBadge } from "@/features/portal/components/customer-state-badge";
import type { PortalPedido } from "@/features/portal/schemas";
import { formatDate } from "@/lib/format";

export function SentPedidoList({ pedidos }: { pedidos: PortalPedido[] }) {
  return (
    <ul aria-label="Pedidos enviados">
      {pedidos.map((pedido) => (
        <li key={pedido.id} className="border-b border-border last:border-b-0">
          <Link
            href={`/portal/sent/${pedido.id}`}
            className="flex min-h-16 items-center gap-3 px-4 py-3 outline-none hover:bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="flex flex-col">
                <span className="font-semibold tabular-nums">{pedido.number}</span>
                <span className="text-sm text-muted-foreground">Enviado el {formatDate(pedido.submitted_at)}</span>
              </span>
              <CustomerStateBadge state={pedido.state} />
            </span>
            <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
