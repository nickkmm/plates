"use client";

import type { ReactNode } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useReturnFocus } from "@/components/use-return-focus";

type SidePanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Shown as the heading and used as the dialog's accessible name. */
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  closeLabel?: string;
};

// Details over the list, from the right (full width on narrow screens). Focus
// stays inside while open, Esc closes, and focus returns to what opened it;
// the list behind keeps its scroll position. Open state comes from props.
export function SidePanel({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  closeLabel = "Cerrar",
}: SidePanelProps) {
  const returnFocus = useReturnFocus();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        closeLabel={closeLabel}
        className="gap-0"
        {...returnFocus}
        // A click on a toast (its Deshacer) leaves the panel open.
        onInteractOutside={(event) => {
          if (event.target instanceof Element && event.target.closest("[data-sonner-toaster]")) event.preventDefault();
        }}
        {...(description ? {} : { "aria-describedby": undefined })}
      >
        <SheetHeader className="border-b pr-16">
          <SheetTitle className="text-lg font-semibold break-words">{title}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        <div
          tabIndex={0}
          className="flex-1 overflow-y-auto p-4 outline-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring"
        >
          {children}
        </div>
        {footer && (
          <SheetFooter className="mt-0 border-t sm:flex-row sm:justify-end">{footer}</SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
