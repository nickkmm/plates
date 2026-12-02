"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { NoPermissionState } from "@/features/shell/components/no-permission-state";
import { landingItem } from "@/features/shell/nav";
import { useSession } from "@/lib/auth";

// "/": the first screen the user may open, in the order of Flask's
// landing_url(). The target comes only from nav.ts, never from the URL. A
// legacy target replaces the location, so Back doesn't return to "/".
export function LandingRedirect() {
  const session = useSession();
  const router = useRouter();
  const target = session.status === "authenticated" ? landingItem(session.permissions) : null;

  useEffect(() => {
    if (!target) return;
    if (target.legacy) window.location.replace(target.href);
    else router.replace(target.href);
  }, [target, router]);

  if (session.status === "authenticated" && !target) return <NoPermissionState />;
  return <SkeletonBlock />;
}
