"use client";

import { cn } from "cn";
import { type Stage, STAGES, STAGE_TAB_LABELS, type StageCounts } from "@/features/declarations/schemas";

type StageTabsProps = {
  stage: Stage;
  /** From the latest list answer; none while the first one loads. */
  counts: StageCounts | undefined;
  /** The tab's URL, so it also opens in a new tab. */
  hrefFor: (stage: Stage) => string;
  onSelect: (stage: Stage) => void;
};

// The stages as links with their counts; the current one has aria-current.
// Below sm they scroll sideways inside their own strip.
export function StageTabs({ stage, counts, hrefFor, onSelect }: StageTabsProps) {
  return (
    <nav aria-label="Etapas" className="-mx-1 overflow-x-auto px-1 pb-1">
      <ul className="flex min-w-max gap-1 border-b">
        {STAGES.map((value) => {
          const current = value === stage;
          const count = counts?.[value];
          return (
            <li key={value}>
              <a
                href={hrefFor(value)}
                aria-current={current ? "page" : undefined}
                aria-label={count === undefined ? undefined : `${STAGE_TAB_LABELS[value]}, ${count}`}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                  event.preventDefault();
                  onSelect(value);
                }}
                className={cn(
                  "relative -mb-px flex min-h-11 items-center gap-2 rounded-t-md border-b-2 border-transparent px-3 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring",
                  current && "border-foreground font-semibold text-foreground",
                )}
              >
                {STAGE_TAB_LABELS[value]}
                {count !== undefined && (
                  <span
                    className={cn(
                      "min-w-6 rounded-full px-1.5 text-center text-xs leading-5 tabular-nums",
                      current ? "bg-foreground text-background" : "bg-muted text-foreground",
                    )}
                  >
                    {count}
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
