import { createParser, parseAsInteger, parseAsString, parseAsStringLiteral } from "nuqs";
import { PRODUCTION_STATUSES } from "@/features/production";
import { PAYMENT_METHODS } from "@/lib/plate-values";

// /orders' URL state: the search, the order-date range, the customer, the
// payment method, the production status (?status=, the API's
// production_status), the open order and the open *Buscar por archivo* panel
// (?lookup=1). A reload or a shared link restores the filters and the panel;
// an unknown value reads as no filter.

// A flag written as 1, the form of the old search by file's 301 to
// /orders?lookup=1; "true" reads as on too.
const parseAsFlag = createParser({
  parse: (value) => (value === "1" || value.toLowerCase() === "true" ? true : null),
  serialize: () => "1",
});

export const ORDERS_URL_STATE = {
  q: parseAsString.withDefault(""),
  from: parseAsString,
  to: parseAsString,
  customer: parseAsString.withDefault(""),
  company: parseAsInteger,
  payment_method: parseAsStringLiteral(PAYMENT_METHODS),
  status: parseAsStringLiteral(PRODUCTION_STATUSES),
  order: parseAsInteger,
  lookup: parseAsFlag,
};
