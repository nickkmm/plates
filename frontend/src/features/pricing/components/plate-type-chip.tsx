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
        "inline-block rounded-[4px] border-[1.5px] px-2 text-xs leading-6 font-bold tracking-[0.04em]",
        style.background,
        style.text,
        style.border,
      )}
    >
      {type}
    </span>
  );
}
