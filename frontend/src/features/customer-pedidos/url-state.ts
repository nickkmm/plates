import { createSerializer, parseAsInteger, parseAsStringLiteral } from "nuqs";
import { DEFAULT_TAB, TABS } from "@/features/customer-pedidos/schemas";

export const CUSTOMER_PEDIDOS_URL_STATE = {
  tab: parseAsStringLiteral(TABS).withDefault(DEFAULT_TAB),
  pedido: parseAsInteger,
};

export const customerPedidosUrl = createSerializer(CUSTOMER_PEDIDOS_URL_STATE);
