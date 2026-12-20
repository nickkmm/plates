export const portalKeys = {
  all: ["portal"] as const,
  openPedido: () => [...portalKeys.all, "open-pedido"] as const,
  sentPedidos: () => [...portalKeys.all, "sent-pedidos"] as const,
  returnedPedidos: () => [...portalKeys.sentPedidos(), "returned"] as const,
};
