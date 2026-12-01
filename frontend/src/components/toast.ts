import { toast } from "sonner";

type UndoOptions = { label?: string; onUndo: () => void };

// Success messages, with Undo for reversible actions (docs/FRONTEND.md, "UX
// principles", 4). Clicking Undo calls onUndo once and closes the toast.
export function toastSuccess(message: string, options?: { undo?: UndoOptions }) {
  const undo = options?.undo;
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
