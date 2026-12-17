import { cn } from "cn";
import { CheckIcon } from "lucide-react";
import { STEPS, type StepId } from "@/features/declarations/steps";

// The steps as a road: the line is solid yellow up to the current step and
// dashed ahead of it. It shows where the form is; it is not a way to move.
export function StepIndicator({ step }: { step: StepId }) {
  const current = STEPS.findIndex(({ id }) => id === step);

  return (
    <div className="top-bar-scheme flex flex-col gap-3 rounded-xl p-4">
      <p className="text-sm leading-normal font-semibold">
        Paso {current + 1} de {STEPS.length}
      </p>
      <ol aria-label="Pasos de la declaración" className="flex gap-1.5">
        {STEPS.map(({ id, label }, position) => {
          const done = position < current;
          return (
            <li
              key={id}
              aria-current={position === current ? "step" : undefined}
              className={cn(
                "flex min-w-0 flex-auto flex-col gap-2 border-t-4 pt-2 text-xs leading-tight",
                position <= current ? "border-brand-yellow text-foreground" : "border-dashed border-muted-foreground text-muted-foreground",
                position === current && "font-semibold",
              )}
            >
              {done ? (
                <CheckIcon aria-hidden="true" className="size-4 text-brand-yellow" />
              ) : (
                <span aria-hidden="true" className="h-4 tabular-nums">
                  {position + 1}
                </span>
              )}
              <span>
                {label}
                {done && <span className="sr-only">, completado</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
