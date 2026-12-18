import { cn } from "cn";

export type StatusTone = "neutral" | "success" | "warning" | "danger" | "info";

// Light success text is darkened: the success token on its tint is 3.7:1,
// below the 4.5:1 AA needs for small text.
const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: "bg-muted text-foreground",
  success:
    "bg-success-tint text-[color-mix(in_oklch,var(--success),black_25%)] dark:text-success",
  warning: "bg-warning-tint text-warning",
  danger: "bg-danger-tint text-danger",
  info: "bg-info-tint text-info",
};

// A status as a colored label. Screens map their own statuses to a tone; the
// label is always shown, so color is never the only cue.
export function StatusBadge({
  tone,
  label,
  className,
  wrap = false,
}: {
  tone: StatusTone;
  label: string;
  className?: string;
  // Lets a long label break over two lines instead of being cut, for a
  // narrow cell that can't give the badge its full width.
  wrap?: boolean;
}) {
  return (
    <span
      data-tone={tone}
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 px-2.5 py-0.5 text-xs font-semibold",
        wrap ? "rounded-md" : "rounded-full",
        TONE_CLASSES[tone],
        className,
      )}
    >
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
      <span className={wrap ? "break-words whitespace-normal" : "truncate"}>{label}</span>
    </span>
  );
}
