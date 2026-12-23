import { TextLink } from "@/features/customer-pedidos/components/text-link";
import type { CustomerPedido } from "@/features/customer-pedidos/schemas";

type AttendedOrderProps = { order: NonNullable<CustomerPedido["order"]>; linked: boolean };

export function AttendedOrder({ order, linked }: AttendedOrderProps) {
  return (
    <p className="rounded-lg border border-info bg-info-tint p-4 text-sm text-foreground">
      Atendido con el pedido{" "}
      <TextLink href={`/orders?order=${order.id}`} linked={linked}>
        {order.order_number ?? order.id}
      </TextLink>
    </p>
  );
}
