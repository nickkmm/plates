import type { Ref } from "react";
import { StatusBadge } from "@/components/status-badge";
import { stateOf } from "@/features/customer-pedidos/schemas";

type PedidoHeaderProps = { number: string; state: string; headingRef?: Ref<HTMLHeadingElement> };

export function PedidoHeader({ number, state, headingRef }: PedidoHeaderProps) {
  const { label, tone } = stateOf(state);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="rounded-sm text-xl font-semibold text-foreground outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Pedido de cliente {number}
      </h2>
      <StatusBadge tone={tone} label={label} />
    </div>
  );
}
