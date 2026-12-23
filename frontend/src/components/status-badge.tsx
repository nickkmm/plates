import { cn } from "cn";
import { StatusSign, type StatusTone } from "@/components/status-sign";

export type { StatusTone };

type StatusBadgeProps = {
  tone: StatusTone;
  label: string;
  className?: string;
  wrap?: boolean;
  sign?: boolean;
};

export function StatusBadge({ tone, label, className, wrap = false, sign = true }: StatusBadgeProps) {
  return (
    <span
      data-tone={tone}
      className={cn("inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-foreground", className)}
    >
      {sign && <StatusSign tone={tone} />}
      <span className={wrap ? "break-words whitespace-normal" : "truncate"}>{label}</span>
    </span>
  );
}
