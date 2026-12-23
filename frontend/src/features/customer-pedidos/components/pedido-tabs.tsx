"use client";

import { cn } from "cn";
import { type Tab, TAB_LABELS, type TabCounts, TABS } from "@/features/customer-pedidos/schemas";

type PedidoTabsProps = {
  tab: Tab;
  counts: TabCounts | undefined;
  hrefFor: (tab: Tab) => string;
  onSelect: (tab: Tab) => void;
};

export function PedidoTabs({ tab, counts, hrefFor, onSelect }: PedidoTabsProps) {
  return (
    <nav aria-label="Estados" className="-mx-1 overflow-x-auto px-1 pb-1">
      <ul className="flex min-w-max gap-1 border-b">
        {TABS.map((value) => {
          const current = value === tab;
          return (
            <li key={value}>
              <a
                href={hrefFor(value)}
                aria-current={current ? "page" : undefined}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                  event.preventDefault();
                  onSelect(value);
                }}
                className={cn(
                  "relative -mb-px flex min-h-11 items-center gap-2 rounded-t-md border-b-2 border-transparent px-2 text-sm sm:px-3 text-muted-foreground hover:text-foreground focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring",
                  current && "border-foreground font-semibold text-foreground",
                )}
              >
                {TAB_LABELS[value]}
                {counts && (
                  <span
                    className={cn(
                      "min-w-6 rounded-full px-1.5 text-center text-xs leading-5 tabular-nums",
                      current ? "bg-foreground text-background" : "bg-muted text-foreground",
                    )}
                  >
                    {counts[value]}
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
