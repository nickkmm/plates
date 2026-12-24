import { cn } from "cn";
import { StatusBadge } from "@/components/status-badge";
import { type CustomerPedidoSummary, lineCountText, stateOf, UNKNOWN_CUSTOMER } from "@/features/customer-pedidos/schemas";
import { formatDateTime } from "@/lib/format";

type PedidoRowProps = {
  pedido: CustomerPedidoSummary;
  selected: boolean;
  onSelect: () => void;
  onOpen: () => void;
};

export function PedidoRow({ pedido, selected, onSelect, onOpen }: PedidoRowProps) {
  const { label, tone } = stateOf(pedido.state);
  return (
    <button
      type="button"
      data-pedido-id={pedido.id}
      aria-current={selected ? "true" : undefined}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        onOpen();
      }}
      className={cn(
        "relative flex w-full flex-col gap-1.5 px-4 py-3 text-left text-sm hover:bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring",
        selected && "bg-muted before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-primary",
      )}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className={cn("tabular-nums", selected && "font-semibold")}>{pedido.number}</span>
        <StatusBadge tone={tone} label={label} />
      </span>
      <span className={cn("max-w-full truncate", selected ? "font-semibold" : "font-medium")}>
        {pedido.customer?.name ?? UNKNOWN_CUSTOMER}
      </span>
      <span className="flex w-full flex-wrap justify-between gap-x-3 text-muted-foreground">
        <span>{formatDateTime(pedido.submitted_at)}</span>
        <span>{lineCountText(pedido.line_count)}</span>
      </span>
      {pedido.order?.order_number && <span className="text-muted-foreground">Pedido {pedido.order.order_number}</span>}
    </button>
  );
}
