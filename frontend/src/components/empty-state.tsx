import type { ReactNode } from "react";

// One line saying what is empty, and the next action (docs/FRONTEND.md,
// "Writing the interface", rule 7).
export function EmptyState({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
      {action}
    </div>
  );
}
