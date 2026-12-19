"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { usePendingDeclarationCount } from "@/features/declarations";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CommandPalette } from "@/features/shell/components/command-palette";
import { DesktopSidebar } from "@/features/shell/components/desktop-sidebar";
import { MobileNav } from "@/features/shell/components/mobile-nav";
import { SearchButton } from "@/features/shell/components/search-button";
import { ShellSkeleton } from "@/features/shell/components/shell-skeleton";
import { ShellUserMenu } from "@/features/shell/components/shell-user-menu";
import { StatusMessage } from "@/features/shell/components/status-message";
import { TopBar } from "@/features/shell/components/top-bar";
import { useSetCommandPaletteOpen } from "@/features/shell/context/command-palette-context";
import { usePaletteShortcut } from "@/features/shell/hooks/use-palette-shortcut";
import { useShortcutKeys } from "@/features/shell/hooks/use-shortcut-keys";
import { useSidebarCollapsed } from "@/features/shell/hooks/use-sidebar-collapsed";
import { visibleNavGroups } from "@/features/shell/nav";
import { sessionKeys, useHomeGuard, useSession } from "@/lib/auth";

// The frame of every signed-in Next page: top bar, sidebar (a drawer below
// lg), the Ctrl+K palette and the main area. The page only renders once the
// session is known; while it loads, or while the API client sends an
// unauthenticated user to /login, the shell shows its skeleton. A user who
// belongs elsewhere (a pending password change, a portal user) never gets the
// shell either: the skeleton stays while useHomeGuard replaces the URL.
export function AppShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const setPaletteOpen = useSetCommandPaletteOpen();
  const shortcutKeys = useShortcutKeys();
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  usePaletteShortcut();

  const staff = useHomeGuard("/");
  const authenticated = session.status === "authenticated" && staff;
  const groups = visibleNavGroups(session.permissions);
  // The declarations entry shows how many wait for review (none without
  // declarations.review, or for a user kept out of the shell: the hook asks
  // nothing then).
  const counts = { declarations: usePendingDeclarationCount(staff) };

  return (
    <TooltipProvider>
      <div className="flex min-h-dvh flex-1 flex-col">
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Saltar al contenido
        </a>
        <TopBar
          menu={authenticated && <MobileNav groups={groups} pathname={pathname} counts={counts} />}
          search={authenticated && <SearchButton keys={shortcutKeys} onClick={() => setPaletteOpen(true)} />}
          userMenu={authenticated && <ShellUserMenu username={session.user.username} />}
        />
        <div className="flex flex-1">
          {!authenticated && session.status !== "error" ? (
            <ShellSkeleton />
          ) : (
            <>
              {authenticated && (
                <DesktopSidebar
                  groups={groups}
                  pathname={pathname}
                  collapsed={collapsed}
                  onCollapsedChange={setCollapsed}
                  counts={counts}
                />
              )}
              <main id="main" tabIndex={-1} className="min-w-0 flex-1 p-4 outline-none sm:p-6 lg:p-8">
                {authenticated ? (
                  children
                ) : (
                  <StatusMessage
                    title="No pudimos cargar tu sesión."
                    message="Revisa tu conexión e inténtalo de nuevo."
                    action={
                      <Button variant="primary" onClick={() => queryClient.refetchQueries({ queryKey: sessionKeys.me() })}>
                        Reintentar
                      </Button>
                    }
                  />
                )}
              </main>
            </>
          )}
        </div>
        {authenticated && <CommandPalette />}
      </div>
    </TooltipProvider>
  );
}
