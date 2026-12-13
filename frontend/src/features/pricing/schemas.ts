import type { components } from "@/lib/api/schema";

export type PlateTypePrice = components["schemas"]["PlateTypePriceOut"];
export type PlateTypePriceUpdate = components["schemas"]["PlateTypePriceUpdate"];

// The messages of parse_unit_price in app/pricing/service.py.
export const PRICE_REQUIRED_MESSAGE = "El precio no puede estar vacío.";
export const PRICE_NOT_POSITIVE_MESSAGE = "El precio tiene que ser mayor que cero.";
export const PRICE_TOO_HIGH_MESSAGE = "El precio es demasiado alto.";
// plate_type_prices.unit_price is NUMERIC(12,2): MAX_UNIT_PRICE in the service.
export const MAX_UNIT_PRICE = 9_999_999_999;

/** The message for a price the API would refuse, or null when it is valid. */
export function validatePrice(value: number | null): string | null {
  if (value === null) return PRICE_REQUIRED_MESSAGE;
  if (value <= 0) return PRICE_NOT_POSITIVE_MESSAGE;
  if (value > MAX_UNIT_PRICE) return PRICE_TOO_HIGH_MESSAGE;
  return null;
}
