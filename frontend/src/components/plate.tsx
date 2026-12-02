import { cn } from "@/lib/utils";
import { formatPlate } from "@/lib/format";
import { plateStyle } from "@/components/plate-style";

// A plate number drawn like the real plate. The type is the tooltip and part
// of the text a screen reader reads, so the color is never the only cue.
export function Plate({ number, type }: { number: string; type: string }) {
  const style = plateStyle(type);

  return (
    <span
      title={type || undefined}
      className={cn(
        "inline-block rounded-[4px] border-[1.5px] px-1.5 font-mono text-xs leading-5 font-bold tracking-[0.06em]",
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
