"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SessionUserMenu } from "@/components/session-user-menu";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PortalNav } from "@/features/portal/components/portal-nav";
import { sessionKeys, useHomeGuard, useSession } from "@/lib/auth";

export function PortalShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const allowed = useHomeGuard("/portal");
  const signedIn = session.status === "authenticated" && allowed;
  const name = signedIn ? (session.customer?.name ?? session.user.username) : "";

  return (
    <TooltipProvider>
      <div className="flex min-h-dvh flex-1 flex-col">
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Saltar al contenido
        </a>
        <TopBar homeHref="/portal" userMenu={signedIn && <SessionUserMenu username={name} />} />
        {signedIn && <PortalNav pathname={pathname} />}
        <main id="main" tabIndex={-1} className="flex-1 p-4 outline-none sm:p-6">
          {session.status === "error" ? (
            <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
              <h1 className="text-2xl font-semibold">No pudimos cargar tu sesión.</h1>
              <p className="text-muted-foreground">Revisa tu conexión e inténtalo de nuevo.</p>
              <Button variant="primary" onClick={() => queryClient.refetchQueries({ queryKey: sessionKeys.me() })}>
                Reintentar
              </Button>
            </div>
          ) : signedIn ? (
            children
          ) : (
            <SkeletonBlock className="mx-auto h-64 max-w-[640px] lg:max-w-[1080px]" />
          )}
        </main>
      </div>
    </TooltipProvider>
  );
}
