import type { StatusTone } from "@/components/status-badge";

/** The StatusBadge tone of each production status. */
export const STATUS_TONES: Record<string, StatusTone> = {
  pending: "neutral",
  in_progress: "info",
  ready: "warning",
  delivered: "success",
};
