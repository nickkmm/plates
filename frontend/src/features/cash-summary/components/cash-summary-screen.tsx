"use client";

import { CashSummaryNoPermission } from "@/features/cash-summary/components/cash-summary-no-permission";
import { CashSummaryView } from "@/features/cash-summary/components/cash-summary-view";
import { usePermission } from "@/lib/auth";

// The report is for cash_summary.view, as the Flask one was; the API
// enforces it again. The shell renders pages only once the session is known.
export function CashSummaryScreen() {
  const allowed = usePermission("cash_summary.view");
  if (!allowed) return <CashSummaryNoPermission />;
  return <CashSummaryView />;
}
