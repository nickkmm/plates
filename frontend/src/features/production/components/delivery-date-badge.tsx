import { StatusBadge } from "@/components/status-badge";
import { deliveryTone } from "@/features/production/steps";
import { formatDate } from "@/lib/format";

const PREFIX = { danger: "Vencida", warning: "Hoy", neutral: "" } as const;

// The delivery date of an order: overdue in red, today in amber, said in
// words too, so the color is never the only cue. Nothing without a date.
export function DeliveryDateBadge({ date, today, className }: { date: string | null; today: string; className?: string }) {
  if (!date) return null;
  const tone = deliveryTone(date, today);
  const label = PREFIX[tone] ? `${PREFIX[tone]}, ${formatDate(date)}` : formatDate(date);
  return <StatusBadge tone={tone} label={label} sign={tone !== "neutral"} className={className} />;
}
