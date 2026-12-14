import { cn } from "cn";
import { consumedPercent } from "@/features/inventory/schemas";

type ConsumptionBarProps = {
  /** The bar's accessible name, e.g. "Consumo de CARRO PARTICULAR". */
  label: string;
  prepared: number;
  consumed: number;
};

// How much of the prepared material was consumed: a native progress bar
// capped at 100 %, red once consumption passes what was prepared, with the
// percent also as text.
export function ConsumptionBar({ label, prepared, consumed }: ConsumptionBarProps) {
  const percent = consumedPercent(prepared, consumed);
  const over = percent > 100;
  const text = `${percent}\u{a0}% consumido`;

  return (
    <div className="flex flex-col gap-1.5">
      <progress
        aria-label={label}
        aria-valuetext={text}
        value={Math.min(percent, 100)}
        max={100}
        className={cn(
          "h-2 w-full appearance-none overflow-hidden rounded-full bg-muted",
          "[&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:rounded-full",
          over
            ? "[&::-moz-progress-bar]:bg-danger [&::-webkit-progress-value]:bg-danger"
            : "[&::-moz-progress-bar]:bg-foreground [&::-webkit-progress-value]:bg-foreground",
        )}
      />
      <p className={cn("text-sm tabular-nums", over ? "text-danger" : "text-muted-foreground")}>{text}</p>
    </div>
  );
}
