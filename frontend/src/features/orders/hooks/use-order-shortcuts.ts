import { useEffect } from "react";
import { useReading } from "@/features/orders/context/order-prefill-context";
import { useSaveActions, useSaving } from "@/features/orders/context/order-save-context";
import { CUSTOMER_SEARCH_KEY, fieldId } from "@/features/orders/field-id";
import { useAddLine } from "@/features/orders/hooks/use-add-line";

// Any open dialog, the command palette, a menu or a list being chosen from.
const OPEN_LAYER = ["dialog", "alertdialog", "menu", "listbox"]
  .map((role) => `[role="${role}"][data-state="open"]`)
  .join(", ");

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.matches("input, textarea, select, [contenteditable='true']");
}

// A click opens the list too, with the cursor in its search field.
function openCustomerSearch() {
  document.getElementById(fieldId(CUSTOMER_SEARCH_KEY))?.click();
}

// Ctrl+Enter saves, Alt+N adds a line and "/" opens the customer search, only
// on this screen and never behind a dialog.
export function useOrderShortcuts() {
  const { save } = useSaveActions();
  const saving = useSaving();
  const reading = useReading();
  const addLine = useAddLine();

  useEffect(() => {
    function actionFor(event: KeyboardEvent): (() => void) | null {
      const command = event.ctrlKey || event.metaKey;
      if (event.key === "Enter" && command && !event.altKey && !event.shiftKey) return save;
      if (event.code === "KeyN" && event.altKey && !command && !event.shiftKey) return addLine;
      if (event.key === "/" && !command && !event.altKey && !isTyping(event.target)) {
        return openCustomerSearch;
      }
      return null;
    }
    function handleKeyDown(event: KeyboardEvent) {
      const action = actionFor(event);
      if (!action || document.querySelector(OPEN_LAYER)) return;
      event.preventDefault();
      if (!event.repeat && !saving && !(reading && action === save)) action();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [addLine, reading, save, saving]);
}
