import { createSerializer, parseAsInteger, parseAsString, parseAsStringLiteral } from "nuqs";

// /production's URL state: the view (board or list), the search, the
// customer, the delivery-date range, the wall display and the open order
// panel. Filters apply to both views, so a reload or a shared link restores
// the same screen.
export const PRODUCTION_URL_STATE = {
  view: parseAsStringLiteral(["board", "list"] as const).withDefault("board"),
  q: parseAsString.withDefault(""),
  customer: parseAsString.withDefault(""),
  from: parseAsString,
  to: parseAsString,
  display: parseAsStringLiteral(["wall"] as const),
  order: parseAsInteger,
};

/** A /production URL with these params; defaults are left out. */
export const productionUrl = createSerializer(PRODUCTION_URL_STATE);
