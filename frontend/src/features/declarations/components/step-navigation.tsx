import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

type StepNavigationProps = {
  /** Absent on the first step. */
  onBack?: () => void;
  /** The button that submits the form around it. */
  submitLabel: string;
  /** Holds both buttons while the declaration is sent. */
  sending?: boolean;
  /** Shown above the buttons, like the progress of the upload. */
  children?: ReactNode;
};

// Stays at the bottom of the screen while the step scrolls behind it.
export function StepNavigation({ onBack, submitLabel, sending = false, children }: StepNavigationProps) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 flex flex-col gap-3 border-t bg-background px-4 py-3">
      {children}
      <div className="flex gap-3">
        {onBack && (
          <Button type="button" variant="ghost" size="lg" onClick={onBack} disabled={sending}>
            Atrás
          </Button>
        )}
        <Button type="submit" variant="primary" size="lg" loading={sending} className="ml-auto flex-1 sm:flex-none">
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
