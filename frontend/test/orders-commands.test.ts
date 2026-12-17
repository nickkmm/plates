import { afterEach, describe, expect, it, vi } from "vitest";
import { getOrderCommands, orderCommandSource } from "@/features/orders";
import { summaryOrder } from "@/features/orders/components/story-fixtures";

function stubOrders(items: unknown[]) {
  const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ items }), { headers: { "Content-Type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the orders palette source", () => {
  it("is the Pedidos group, for records.view", () => {
    expect(orderCommandSource).toMatchObject({ id: "orders", heading: "Pedidos", permission: "records.view" });
  });

  it("asks nothing for a query under 3 characters", async () => {
    const fetchMock = stubOrders([]);
    expect(await getOrderCommands("")).toEqual([]);
    expect(await getOrderCommands("  ab  ")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("searches q with a limit of 8 and opens each order's panel", async () => {
    const fetchMock = stubOrders([summaryOrder(26, { order_number: "4127" }), summaryOrder(30, { order_number: "4130", customer: "MARIA LOPEZ" })]);
    expect(await getOrderCommands(" abc1 ")).toEqual([
      { id: "26", label: "Pedido 4127, TRANSITOS SAS", href: "/orders?order=26" },
      { id: "30", label: "Pedido 4130, MARIA LOPEZ", href: "/orders?order=30" },
    ]);
    const input = fetchMock.mock.calls[0]![0];
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
    expect(url.pathname).toBe("/api/orders");
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: "abc1", limit: "8" });
  });
});
