import { KanbanIcon, ListIcon, MonitorIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type View = "board" | "list";

type ProductionHeaderActionsProps = {
  view: View;
  onViewChange: (view: View) => void;
  onWallDisplay: () => void;
};

const VIEWS = [
  { value: "board", label: "Tablero", icon: KanbanIcon },
  { value: "list", label: "Lista", icon: ListIcon },
] as const;

// The view switch (board or list) and the wall display toggle.
export function ProductionHeaderActions({ view, onViewChange, onWallDisplay }: ProductionHeaderActionsProps) {
  return (
    <>
      <div role="group" aria-label="Vista" className="flex rounded-full border">
        {VIEWS.map(({ value, label, icon: Icon }) => (
          <Button
            key={value}
            variant="ghost"
            aria-pressed={view === value}
            onClick={() => onViewChange(value)}
            className={cn("border-transparent", view === value && "bg-muted")}
          >
            <Icon aria-hidden="true" />
            {label}
          </Button>
        ))}
      </div>
      <Button variant="ghost" onClick={onWallDisplay}>
        <MonitorIcon aria-hidden="true" />
        Pantalla grande
      </Button>
    </>
  );
}
