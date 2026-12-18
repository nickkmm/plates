import { parseAsInteger } from "nuqs";

// /orders/duplicates' URL state: the open plate, so a reload or a shared link
// opens the same one.
export const DUPLICATES_URL_STATE = {
  plate: parseAsInteger,
};
