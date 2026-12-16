// Where the point of sale keeps the order being typed (features/orders). It
// holds a customer's personal data, so signing out removes it: the shell's
// user menu through clearStoredOrderDraft, and the Jinja pages' logout form
// (app/web/templates/_nav.html) with the same key.
export const ORDER_DRAFT_STORAGE_KEY = "orders.draft";

// Fired on window when the draft is removed on purpose, so an open screen
// drops its pending write instead of bringing the draft back.
export const ORDER_DRAFT_CLEARED_EVENT = "orders:draft-cleared";

/** Removes the stored draft; blocked storage has nothing to remove. */
export function clearStoredOrderDraft(): void {
  try {
    window.localStorage.removeItem(ORDER_DRAFT_STORAGE_KEY);
  } catch {
    // Storage is blocked: nothing was ever saved.
  }
  window.dispatchEvent(new Event(ORDER_DRAFT_CLEARED_EVENT));
}
