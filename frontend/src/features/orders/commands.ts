import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { Command, CommandSource } from "@/features/shell";
import { orderHref, type OrderSummary } from "@/features/orders/schemas";

// Below this many characters a search would match most of the table.
export const ORDER_COMMAND_MIN_QUERY = 3;
export const ORDER_COMMAND_LIMIT = 8;

/** "Pedido 4127, TRANSITOS SAS". */
export function orderCommandLabel(order: Pick<OrderSummary, "order_number" | "customer">): string {
  return `Pedido ${order.order_number}, ${order.customer}`;
}

/** The palette's orders: those whose number or a plate contains the query; each opens its panel. */
export async function getOrderCommands(query: string): Promise<Command[]> {
  const q = query.trim();
  if (q.length < ORDER_COMMAND_MIN_QUERY) return [];
  const { items } = unwrap(
    await api.GET("/api/orders", { params: { query: { q, limit: String(ORDER_COMMAND_LIMIT) } } }),
  );
  return items.map((order) => ({ id: String(order.id), label: orderCommandLabel(order), href: orderHref(order.id) }));
}

export const orderCommandSource: CommandSource = {
  id: "orders",
  heading: "Pedidos",
  permission: "records.view",
  getCommands: getOrderCommands,
};
