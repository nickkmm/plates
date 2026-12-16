import { ActivityIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import type { ActivityItem } from "@/features/dashboard/schemas";
import { initials } from "@/features/dashboard/texts";
import { AppLink } from "@/features/shell";
import { formatDateTime, formatRelativeTime } from "@/lib/format";

/** The newest events, each row linking to what changed. */
export function ActivityFeed({ items, now }: { items: readonly ActivityItem[]; now: Date }) {
  if (items.length === 0) return <EmptyState message="Sin actividad reciente" />;
  return (
    <ul className="divide-y">
      {items.map(({ actor, text, at, href }) => (
        <li key={`${at}:${text}`}>
          <AppLink
            href={href}
            className="flex min-h-12 items-center gap-3 rounded-sm py-2 text-sm outline-none hover:underline focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-ring"
          >
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold"
            >
              {actor ? initials(actor) : <ActivityIcon className="size-4" />}
            </span>
            <span className="min-w-0 flex-1 break-words">
              {actor && <strong className="font-semibold">{actor} </strong>}
              {text}
            </span>
            <time dateTime={at} title={formatDateTime(at)} className="shrink-0 text-muted-foreground">
              {formatRelativeTime(at, now)}
            </time>
          </AppLink>
        </li>
      ))}
    </ul>
  );
}
