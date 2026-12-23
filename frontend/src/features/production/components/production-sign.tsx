import { cn } from "cn";
import { SignFrame, StatusSign } from "@/components/status-sign";
import type { ProductionStatus } from "@/features/production/schemas";

export function ProductionSign({ status, className }: { status: ProductionStatus; className?: string }) {
  switch (status) {
    case "pending":
      return <StatusSign tone="neutral" className={className} />;
    case "in_progress":
      return (
        <SignFrame className={cn("text-info", className)}>
          <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M2.5 8h11v4a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 12z" fill="currentColor" />
        </SignFrame>
      );
    case "ready":
      return (
        <SignFrame className={cn("text-warning", className)}>
          <rect x="3.1" y="3.1" width="9.8" height="9.8" rx="1.5" transform="rotate(45 8 8)" fill="currentColor" />
          <path d="M4.8 8h6M8.4 5.6 10.8 8l-2.4 2.4" fill="none" className="stroke-card" strokeWidth="1.5" />
        </SignFrame>
      );
    case "delivered":
      return <StatusSign tone="success" className={className} />;
  }
}
