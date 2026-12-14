import { cn } from "@/lib/utils";
import { formatPlate } from "@/lib/format";
import { plateStyle } from "@/components/plate-style";

const SIZES = {
  default: "rounded-[4px] border-[1.5px] px-1.5 text-xs leading-5",
  // A wall display read from across the workshop.
  lg: "rounded-md border-2 px-2.5 text-xl leading-9",
};

// A plate number drawn like the real plate. The type is the tooltip and part
// of the text a screen reader reads, so the color is never the only cue.
export function Plate({ number, type, size = "default" }: { number: string; type: string; size?: keyof typeof SIZES }) {
  const style = plateStyle(type);

  return (
    <span
      title={type || undefined}
      className={cn(
        "inline-block font-mono font-bold tracking-[0.06em]",
        SIZES[size],
        style.background,
        style.text,
        style.border,
      )}
    >
      {formatPlate(number)}
      {type && <span className="sr-only">, {type}</span>}
    </span>
  );
}
