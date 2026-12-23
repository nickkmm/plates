import { TriangleAlertIcon } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { TextLink } from "@/features/customer-pedidos/components/text-link";
import type { CustomerPedidoLine, PlateOrder } from "@/features/customer-pedidos/schemas";

type LineWarningsProps = {
  line: Pick<CustomerPedidoLine, "format_warnings" | "other_orders">;
  canOpenOrders: boolean;
};

function separator(index: number, count: number): string {
  if (index === 0) return "";
  return index === count - 1 ? " y " : ", ";
}

function OtherOrders({ orders, linked }: { orders: readonly PlateOrder[]; linked: boolean }) {
  return (
    <>
      {orders.length === 1 ? "Ya está en el pedido " : "Ya está en los pedidos "}
      {orders.map((order, index) => (
        <Fragment key={order.id}>
          {separator(index, orders.length)}
          <TextLink href={`/orders?order=${order.id}`} linked={linked}>
            {order.order_number}
          </TextLink>
          {` de ${order.customer}`}
        </Fragment>
      ))}
    </>
  );
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-1.5 text-foreground">
      <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}

export function LineWarnings({ line, canOpenOrders }: LineWarningsProps) {
  const { format_warnings: warnings, other_orders: orders } = line;
  if (warnings.length === 0 && orders.length === 0) return null;
  return (
    <ul aria-label="Avisos de la línea" className="flex flex-col gap-1">
      {warnings.map((warning) => (
        <Warning key={warning}>{warning}</Warning>
      ))}
      {orders.length > 0 && (
        <Warning>
          <OtherOrders orders={orders} linked={canOpenOrders} />
        </Warning>
      )}
    </ul>
  );
}
