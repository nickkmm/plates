import type { Ref } from "react";
import { DateRangePicker } from "@/components/date-range-picker";
import { Button } from "@/components/ui/button";
import { RANGE_PRESETS } from "@/features/cash-summary/schemas";
import type { DateRange } from "@/lib/dates";

type RangeControlsProps = {
  /** The range shown in the picker; null when the URL holds no valid dates. */
  value: DateRange | null;
  /** The label of the preset equal to the range, shown pressed. */
  activePreset: string | null;
  onPreset: (label: string) => void;
  onCustom: (range: DateRange) => void;
  /** The presets' group, so the empty state can move the focus here. */
  ref?: Ref<HTMLDivElement>;
};

// The report's parameters: one press for the usual ranges, or a custom
// range in the calendar. Every control is 44px tall.
export function RangeControls({ value, activePreset, onPreset, onCustom, ref }: RangeControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div ref={ref} role="group" aria-label="Rango del cuadre" className="flex flex-wrap gap-2">
        {RANGE_PRESETS.map((preset) => {
          const pressed = preset.label === activePreset;
          return (
            <Button
              key={preset.label}
              variant={pressed ? "default" : "ghost"}
              aria-pressed={pressed}
              onClick={() => onPreset(preset.label)}
            >
              {preset.label}
            </Button>
          );
        })}
      </div>
      <div className="w-full sm:w-64">
        <DateRangePicker label="Fechas del cuadre" value={value} onChange={onCustom} />
      </div>
    </div>
  );
}
