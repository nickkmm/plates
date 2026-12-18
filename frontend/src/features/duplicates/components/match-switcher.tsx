import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

type MatchSwitcherProps = {
  /** The 0-based position of the match shown. */
  index: number;
  total: number;
  onChange: (index: number) => void;
};

// Which of several matches is compared, and the way to the others. It goes
// round, so neither button is ever disabled under the focus.
export function MatchSwitcher({ index, total, onChange }: MatchSwitcherProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border bg-card py-1 pr-1 pl-4">
      <p aria-live="polite" className="text-sm font-medium text-foreground tabular-nums">
        Coincidencia {index + 1} de {total}
      </p>
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" aria-label="Ver la coincidencia anterior" onClick={() => onChange((index + total - 1) % total)}>
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Ver la coincidencia siguiente" onClick={() => onChange((index + 1) % total)}>
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
