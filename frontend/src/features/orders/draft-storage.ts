import { z } from "zod";
import { isBlankDraft, type OrderDraft, orderDraftSchema } from "@/features/orders/draft-schema";
import { ORDER_DRAFT_STORAGE_KEY } from "@/lib/order-draft-storage";

// Raise it when orderDraftSchema changes shape: older drafts are discarded.
export const DRAFT_VERSION = 2;

const storedDraftSchema = z.object({
  version: z.literal(DRAFT_VERSION),
  user_id: z.number(),
  draft: orderDraftSchema,
});

function parseStored(text: string, userId: number): OrderDraft | null {
  try {
    const result = storedDraftSchema.safeParse(JSON.parse(text));
    return result.success && result.data.user_id === userId ? result.data.draft : null;
  } catch {
    return null;
  }
}

/** This user's draft. One of another user, another version or unreadable is removed. */
export function loadDraft(userId: number): OrderDraft | null {
  try {
    const text = window.localStorage.getItem(ORDER_DRAFT_STORAGE_KEY);
    if (text === null) return null;
    const draft = parseStored(text, userId);
    if (!draft) window.localStorage.removeItem(ORDER_DRAFT_STORAGE_KEY);
    return draft;
  } catch {
    // Storage is blocked: the screen works without a draft.
    return null;
  }
}

/** Keeps the draft; a blank one leaves nothing stored. */
export function saveDraft(userId: number, draft: OrderDraft): void {
  try {
    if (isBlankDraft(draft)) {
      window.localStorage.removeItem(ORDER_DRAFT_STORAGE_KEY);
    } else {
      const stored = { version: DRAFT_VERSION, user_id: userId, draft };
      window.localStorage.setItem(ORDER_DRAFT_STORAGE_KEY, JSON.stringify(stored));
    }
  } catch {
    // Storage is blocked or full: the order is only kept in memory.
  }
}
