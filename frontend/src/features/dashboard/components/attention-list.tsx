import { CalendarClockIcon, CopyCheckIcon, FileQuestionMarkIcon, FileSignatureIcon, InboxIcon, type LucideIcon, PackageMinusIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import type { AttentionItem } from "@/features/dashboard/schemas";
import { attentionText } from "@/features/dashboard/texts";
import { AppLink } from "@/features/shell";
import { formatNumber } from "@/lib/format";

const ICONS: Record<string, LucideIcon> = {
  overdue_deliveries: CalendarClockIcon,
  declarations_to_review: FileSignatureIcon,
  customer_pedidos_to_attend: InboxIcon,
  possible_duplicates: CopyCheckIcon,
  doubtful_data: FileQuestionMarkIcon,
  low_blanks: PackageMinusIcon,
};

/** What needs someone today, each row linking to where it is solved. */
export function AttentionList({ items }: { items: readonly AttentionItem[] }) {
  // A kind from a newer API is skipped: there are no words for it here.
  const rows = items.flatMap((item) => {
    const text = attentionText(item);
    return text === null ? [] : [{ ...item, text }];
  });
  if (rows.length === 0) return <EmptyState message="Todo al día" />;
  return (
    <ul className="divide-y">
      {rows.map(({ kind, category, count, href, text }) => {
        const Icon = ICONS[kind];
        return (
          <li key={`${kind}:${category}`}>
            <AppLink
              href={href}
              className="flex min-h-12 items-center gap-3 rounded-sm py-2 text-sm outline-none hover:underline focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-ring"
            >
              <Icon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 break-words">{text}</span>
              {count !== null && <span className="text-base font-semibold tabular-nums">{formatNumber(count)}</span>}
            </AppLink>
          </li>
        );
      })}
    </ul>
  );
}
