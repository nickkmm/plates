import { Fragment } from "react";
import { type ExistingOrder, orderHref } from "@/features/orders/schemas";

type OrderRef = Pick<ExistingOrder, "id" | "order_number">;

/** "4127", "4127 y 4130", "4127, 4130 y 4131". */
function separator(index: number, count: number): string {
  if (index === 0) return "";
  return index === count - 1 ? " y " : ", ";
}

/** One order number, linked (in a new tab, so the order being typed stays) when the user may open it. */
export function OrderLink({ order, linked }: { order: OrderRef; linked: boolean }) {
  if (!linked) return order.order_number;
  return (
    <a
      href={orderHref(order.id)}
      target="_blank"
      rel="noopener"
      className="rounded-sm font-semibold underline underline-offset-2 outline-none focus-visible:outline-3 focus-visible:outline-ring"
    >
      {order.order_number}
      <span className="sr-only"> (se abre en otra pestaña)</span>
    </a>
  );
}

type ExistingOrdersWarningProps = {
  id: string;
  orders: readonly OrderRef[];
  linked: boolean;
  /** The same plate is on another line of this order. */
  repeated?: boolean;
};

// The early warning under a plate or an order number that is already used. It
// blocks nothing: the save asks.
export function ExistingOrdersWarning({ id, orders, linked, repeated = false }: ExistingOrdersWarningProps) {
  return (
    <div id={id} role="status" className="flex flex-col gap-1 text-sm leading-normal text-warning empty:hidden">
      {orders.length > 0 && (
        <p>
          {orders.length === 1 ? "Ya está en el pedido " : "Ya está en los pedidos "}
          {orders.map((order, index) => (
            <Fragment key={order.id}>
              {separator(index, orders.length)}
              <OrderLink order={order} linked={linked} />
            </Fragment>
          ))}
        </p>
      )}
      {repeated && <p>Se repite en este pedido</p>}
    </div>
  );
}
