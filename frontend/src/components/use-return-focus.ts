import { useRef } from "react";

// Radix dialogs return focus to their own Trigger only. Screens open the side
// panel and the confirm dialog from props (a row, a menu item), so these
// handlers remember what had focus on open and focus it again on close,
// without scrolling the list behind.
export function useReturnFocus() {
  const previous = useRef<HTMLElement | null>(null);

  return {
    onOpenAutoFocus: () => {
      previous.current = document.activeElement as HTMLElement | null;
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      previous.current?.focus({ preventScroll: true });
      previous.current = null;
    },
  };
}
