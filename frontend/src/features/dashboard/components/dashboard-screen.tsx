"use client";

import { hasDashboard, visibleBlocks } from "@/features/dashboard/blocks";
import { DashboardBlocks } from "@/features/dashboard/components/dashboard-blocks";
import { DashboardHead } from "@/features/dashboard/components/dashboard-head";
import { FirstScreenLink } from "@/features/dashboard/components/first-screen-link";
import { useNow } from "@/features/dashboard/hooks/use-now";
import { landingItem, NoPermissionState } from "@/features/shell";
import { useSession } from "@/lib/auth";

// Inicio (/): what each user needs to see first, read-only. Only users with a
// block ask the API; the rest get a link to their first screen, or Sin
// permisos with no screen at all.
export function DashboardScreen() {
  const session = useSession();
  const now = useNow();
  if (session.status !== "authenticated") return null;

  const firstScreen = landingItem(session.permissions);
  if (!firstScreen) return <NoPermissionState />;
  const blocks = visibleBlocks(session.permissions);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <DashboardHead
        username={session.user.username}
        now={now}
        cashSummary={session.permissions.has("cash_summary.view")}
      />
      {hasDashboard(blocks) ? <DashboardBlocks blocks={blocks} now={now} /> : <FirstScreenLink screen={firstScreen} />}
    </div>
  );
}
