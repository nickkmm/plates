"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { type HomePath, homePath } from "@/lib/auth/home-path";
import { useSession } from "@/lib/auth/session-provider";

/**
 * True once the session is known and the user belongs on `home` (the staff
 * shell passes "/"). A signed-in user who belongs elsewhere is sent there with
 * router.replace, so the page they were kept out of stays out of history.
 */
export function useHomeGuard(home: HomePath): boolean {
  const session = useSession();
  const router = useRouter();
  const target = session.status === "authenticated" ? homePath(session) : null;

  useEffect(() => {
    if (target !== null && target !== home) router.replace(target);
  }, [target, home, router]);

  return target === home;
}
