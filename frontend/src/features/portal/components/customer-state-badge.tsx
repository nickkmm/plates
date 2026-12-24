import { StatusBadge, type StatusTone } from "@/components/status-badge";
import type { PortalPedido } from "@/features/portal/schemas";

const TONES: Record<string, StatusTone> = {
  pending_review: "neutral",
  returned: "warning",
  received: "info",
  in_production: "info",
  ready: "success",
  delivered: "success",
};

export function CustomerStateBadge({ state }: { state: PortalPedido["state"] }) {
  return <StatusBadge tone={TONES[state.code] ?? "neutral"} label={state.label} wrap />;
}
