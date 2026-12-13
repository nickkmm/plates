import { cn } from "cn";
import { plateStyle } from "@/components/plate-style";

// A plate type drawn in its plate's colors (plateStyle, the same classes as
// <Plate>). The text is the type as stored, so the color is never the only cue.
export function PlateTypeChip({ type }: { type: string }) {
  const style = plateStyle(type);

  return (
    <span
      title={type}
      className={cn(
        // On a phone it wraps (the cell is nowrap) and drops the tracking, so
        // the type and the price fit 375 px.
        "inline-block rounded-[4px] border-[1.5px] px-1.5 text-xs leading-6 font-bold whitespace-normal md:px-2 md:tracking-[0.04em]",
        style.background,
        style.text,
        style.border,
      )}
    >
      {type}
    </span>
  );
}
