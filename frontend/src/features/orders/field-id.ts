// The customer combobox. While a customer is being created the error key
// "requested_by" belongs to its Nombre field instead.
export const CUSTOMER_SEARCH_KEY = "customer_search";

/** The DOM id of a field, from its error key: "lines.3.city" -> "order-lines-3-city". */
export function fieldId(key: string): string {
  return `order-${key.replace(/[._]/g, "-")}`;
}

// What isn't a field but takes the focus when a save fails because of it.
export const BANNER_KEY = "banner";
export const CUSTOMER_LOAD_ERROR_KEY = "customer_load_error";

/** The field on screen that shows a key's message, or null. */
export function findField(key: string): HTMLElement | null {
  const element = document.getElementById(fieldId(key));
  if (element || key !== "requested_by") return element;
  return document.getElementById(fieldId(CUSTOMER_SEARCH_KEY));
}

/** Focuses a field (or any element with that id), scrolling it into view. False when it isn't there. */
export function focusField(key: string): boolean {
  const element = findField(key);
  element?.focus();
  return element !== null;
}
