"use client";

import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import type { DateRange as DayPickerRange } from "react-day-picker";
import { es } from "react-day-picker/locale";
import { fieldTriggerClass } from "@/components/field-trigger";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { todayInBogota, type DateRange } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export type DateRangePreset = {
  label: string;
  range: (today: string) => DateRange;
};

type DateRangePickerProps = {
  /** Date-only "YYYY-MM-DD" days, both included; null for no range. */
  value: DateRange | null;
  onChange: (value: DateRange) => void;
  /** Quick ranges, computed from today in Bogota. */
  presets?: DateRangePreset[];
  /** The trigger's accessible name. */
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  defaultOpen?: boolean;
};

// The calendar works on local Date objects; only their day matters here.
function toDate(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
}

function toDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function rangeText({ from, to }: DateRange): string {
  return from === to ? formatDate(from) : `${formatDate(from)} - ${formatDate(to)}`;
}

// A range of days for a filter: one click on a preset, or a custom range in
// the calendar (weeks start on Monday). The screen passes the presets.
export function DateRangePicker({
  value,
  onChange,
  presets = [],
  label = "Fechas",
  placeholder = "Elegir fechas",
  disabled = false,
  defaultOpen = false,
}: DateRangePickerProps) {
  const [open, setOpen] = useState(defaultOpen);
  const today = todayInBogota();
  const selected = value ? { from: toDate(value.from), to: toDate(value.to) } : undefined;

  const select = (range: DayPickerRange | undefined) => {
    if (range?.from) onChange({ from: toDay(range.from), to: toDay(range.to ?? range.from) });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={disabled}
        aria-label={`${label}: ${value ? rangeText(value) : placeholder}`}
        className={cn(fieldTriggerClass, "justify-start")}
      >
        <CalendarIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <span className={cn("truncate", !value && "text-muted-foreground")}>
          {value ? rangeText(value) : placeholder}
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={label} className="w-auto flex-col p-0 sm:flex-row">
        {presets.length > 0 && (
          <div className="flex flex-col gap-1 border-b p-2 sm:border-r sm:border-b-0">
            {presets.map((preset) => (
              <Button
                key={preset.label}
                variant="ghost"
                className="justify-start border-transparent"
                onClick={() => {
                  onChange(preset.range(today));
                  setOpen(false);
                }}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        )}
        <Calendar
          mode="range"
          locale={es}
          weekStartsOn={1}
          today={toDate(today)}
          defaultMonth={selected?.from ?? toDate(today)}
          selected={selected}
          onSelect={select}
          className="[--cell-size:--spacing(11)]"
        />
      </PopoverContent>
    </Popover>
  );
}
