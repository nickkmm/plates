import { useEffect, useRef } from "react";
import type { OrderDraft } from "@/features/orders/draft-schema";
import { saveDraft } from "@/features/orders/draft-storage";
import { ORDER_DRAFT_CLEARED_EVENT, ORDER_DRAFT_STORAGE_KEY } from "@/lib/order-draft-storage";

const SAVE_DELAY_MS = 400;

// Keeps the draft in localStorage a moment after the last keystroke, and at
// once when the page is hidden or left. When the draft is removed on purpose
// (a save, a discard or a logout, here or in another tab) the pending write is
// dropped, so it can't bring the draft back.
export function useDraftAutosave(userId: number, draft: OrderDraft) {
  const last = useRef(draft);
  const pending = useRef<OrderDraft | null>(null);

  useEffect(() => {
    if (draft === last.current) return;
    last.current = draft;
    pending.current = draft;
    const timer = setTimeout(() => {
      if (pending.current === draft) {
        pending.current = null;
        saveDraft(userId, draft);
      }
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [userId, draft]);

  useEffect(() => {
    function flush() {
      if (!pending.current) return;
      saveDraft(userId, pending.current);
      pending.current = null;
    }
    function drop() {
      pending.current = null;
    }
    function handleVisibility() {
      if (document.visibilityState === "hidden") flush();
    }
    function handleStorage(event: StorageEvent) {
      if (event.key === ORDER_DRAFT_STORAGE_KEY && event.newValue === null) drop();
    }
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", flush);
    window.addEventListener("storage", handleStorage);
    window.addEventListener(ORDER_DRAFT_CLEARED_EVENT, drop);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(ORDER_DRAFT_CLEARED_EVENT, drop);
      // Leaving for another screen keeps what was just typed.
      flush();
    };
  }, [userId]);
}
