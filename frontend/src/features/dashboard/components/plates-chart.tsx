"use client";

import { cn } from "cn";
import { type KeyboardEvent, useRef, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { axisTicks } from "@/features/dashboard/chart-scale";
import type { PlatesDay } from "@/features/dashboard/schemas";
import { platesDayText } from "@/features/dashboard/texts";
import { formatDayMonth, formatNumber } from "@/lib/format";

// Heights in px; widths are percentages of the plot, so its 12 px text is the
// same size on every screen.
const TOP = 24;
const PLOT = 144;
const BASE = TOP + PLOT;
const HEIGHT = BASE + 24;
const LABEL_EVERY = 4;

/** Placas por día: a bar per day, one tab stop with the arrow keys between bars. */
export function PlatesChart({ days }: { days: readonly PlatesDay[] }) {
  const last = days.length - 1;
  // The bar that Tab reaches, and the one whose tooltip is open.
  const [current, setCurrent] = useState(last);
  const [open, setOpen] = useState<number | null>(null);
  const bars = useRef<(SVGGElement | null)[]>([]);

  const ticks = axisTicks(Math.max(...days.map((day) => day.count)));
  const top = ticks[ticks.length - 1];
  const y = (count: number) => (top === 0 ? BASE : BASE - (count / top) * PLOT);
  const column = 100 / days.length;
  const highlighted = open ?? last;

  function handleKeyDown(event: KeyboardEvent, index: number) {
    if (event.key === "Escape") return setOpen(null);
    const targets: Record<string, number> = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    bars.current[Math.min(Math.max(target, 0), last)]?.focus();
  }

  return (
    <div className="flex gap-2">
      <svg aria-hidden="true" height={HEIGHT} className="w-9 shrink-0 text-xs">
        {ticks.map((tick) => (
          <text key={tick} x="100%" y={y(tick)} dy="0.35em" textAnchor="end" className="fill-muted-foreground tabular-nums">
            {formatNumber(tick)}
          </text>
        ))}
      </svg>
      <svg role="group" aria-label="Placas registradas por día" height={HEIGHT} className="min-w-0 flex-1 overflow-visible text-xs">
        {ticks.map((tick) => (
          <line key={tick} x1="0" x2="100%" y1={y(tick)} y2={y(tick)} className={tick === 0 ? "stroke-muted-foreground" : "stroke-border"} />
        ))}
        {days.map(({ date, count }, index) => {
          const center = `${(index + 0.5) * column}%`;
          return (
            <Tooltip key={date} open={open === index}>
              <TooltipTrigger asChild>
                <g
                  ref={(node) => {
                    bars.current[index] = node;
                  }}
                  role="img"
                  aria-label={platesDayText(count, date)}
                  // The tooltip repeats the name.
                  aria-describedby={undefined}
                  tabIndex={index === current ? 0 : -1}
                  onFocus={() => {
                    setCurrent(index);
                    setOpen(index);
                  }}
                  onBlur={() => setOpen(null)}
                  onPointerEnter={() => setOpen(index)}
                  onPointerLeave={() => setOpen(null)}
                  onKeyDown={(event) => handleKeyDown(event, index)}
                  className="group outline-none"
                >
                  {/* The whole column answers the pointer and shows the focus. */}
                  <rect
                    x={`${index * column}%`}
                    y={TOP - 20}
                    width={`${column}%`}
                    height={PLOT + 20}
                    rx={4}
                    className="fill-transparent stroke-2 group-focus-visible:stroke-ring"
                  />
                  <rect
                    x={`${(index + 0.18) * column}%`}
                    y={y(count)}
                    width={`${0.64 * column}%`}
                    height={BASE - y(count)}
                    rx={2}
                    className={index === highlighted ? "fill-primary stroke-foreground" : "fill-muted-foreground"}
                  />
                  {index === last && (
                    <text x={center} y={y(count) - 6} textAnchor="middle" className="fill-foreground font-semibold tabular-nums">
                      {formatNumber(count)}
                    </text>
                  )}
                </g>
              </TooltipTrigger>
              {/* Unmounted at once, with no exit animation: one tooltip while moving between bars. */}
              {open === index && <TooltipContent sideOffset={4}>{platesDayText(count, date)}</TooltipContent>}
            </Tooltip>
          );
        })}
        <g aria-hidden="true">
          {days.map(({ date }, index) => (
            (last - index) % LABEL_EVERY === 0 && (
              <text
                key={date}
                x={`${(index + 0.5) * column}%`}
                y={HEIGHT - 6}
                textAnchor="middle"
                className={cn("tabular-nums", index === highlighted ? "fill-foreground" : "fill-muted-foreground")}
              >
                {formatDayMonth(date)}
              </text>
            )
          ))}
        </g>
      </svg>
    </div>
  );
}
