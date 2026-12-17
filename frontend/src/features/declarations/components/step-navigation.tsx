import { Button } from "@/components/ui/button";

type StepNavigationProps = {
  /** Absent on the first step. */
  onBack?: () => void;
  /** Whether there is a step to go on to; the button submits the form around it. */
  hasNext: boolean;
};

// Stays at the bottom of the screen while the step scrolls behind it.
export function StepNavigation({ onBack, hasNext }: StepNavigationProps) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 flex gap-3 border-t bg-background px-4 py-3">
      {onBack && (
        <Button type="button" variant="ghost" size="lg" onClick={onBack}>
          Atrás
        </Button>
      )}
      {hasNext && (
        <Button type="submit" variant="primary" size="lg" className="ml-auto flex-1 sm:flex-none">
          Siguiente
        </Button>
      )}
    </div>
  );
}
