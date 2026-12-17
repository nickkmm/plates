import { parseAsInteger, parseAsString, parseAsStringLiteral } from "nuqs";
import { PRODUCTION_STATUSES } from "@/features/production";
import { PAYMENT_METHODS } from "@/features/orders/schemas";

// /orders' URL state: the search, the order-date range, the customer, the
// payment method, the production status (?status=, the API's
// production_status) and the open order. A reload or a shared link restores
// the filters and the panel; an unknown value reads as no filter.
export const ORDERS_URL_STATE = {
  q: parseAsString.withDefault(""),
  from: parseAsString,
  to: parseAsString,
  customer: parseAsString.withDefault(""),
  payment_method: parseAsStringLiteral(PAYMENT_METHODS),
  status: parseAsStringLiteral(PRODUCTION_STATUSES),
  order: parseAsInteger,
};
