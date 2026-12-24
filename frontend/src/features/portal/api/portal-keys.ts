export const portalKeys = {
  all: ["portal"] as const,
  cities: () => [...portalKeys.all, "cities"] as const,
  openPedido: () => [...portalKeys.all, "open-pedido"] as const,
  sentPedidos: () => [...portalKeys.all, "sent-pedidos"] as const,
  sentPedidoList: (plate: string) => [...portalKeys.sentPedidos(), "list", plate] as const,
  sentPedido: (pedidoId: number) => [...portalKeys.sentPedidos(), "detail", pedidoId] as const,
  returnedPedidos: () => [...portalKeys.sentPedidos(), "returned"] as const,
};
