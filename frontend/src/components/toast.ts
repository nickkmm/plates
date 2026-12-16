import { createElement } from "react";
import { toast } from "sonner";

type UndoOptions = { label?: string; onUndo: () => void };
type LinkOptions = { label: string; href: string };

// Drawn like the toaster's action button, with the same 44px hit area.
const LINK_CLASS =
  "relative ml-auto shrink-0 rounded bg-ink-700 px-2 text-xs leading-6 font-semibold text-white outline-none after:absolute after:inset-x-0 after:-inset-y-2.5 after:content-[''] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-foreground";

// Success messages, with Undo for reversible actions (docs/FRONTEND.md, "UX
// principles", 4) or a link to what was saved, which opens in a new tab.
// Clicking Undo calls onUndo once and closes the toast.
export function toastSuccess(message: string, options?: { undo?: UndoOptions; link?: LinkOptions }) {
  const undo = options?.undo;
  const link = options?.link;
  if (link && !undo) {
    const { href, label } = link;
    return toast.success(message, {
      action: createElement("a", { href, target: "_blank", rel: "noopener", className: LINK_CLASS }, label),
    });
  }
  if (!undo) return toast.success(message);

  let undone = false;
  return toast.success(message, {
    action: {
      label: undo.label ?? "Deshacer",
      onClick: () => {
        if (undone) return;
        undone = true;
        undo.onUndo();
      },
    },
  });
}

export function toastError(message: string) {
  return toast.error(message);
}
