"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { useState } from "react";
import { Toaster } from "@/components/toaster";
import { CommandPaletteProvider } from "@/features/shell";
import { SessionProvider } from "@/lib/auth";

// App-wide providers (docs/FRONTEND.md, "Rules"): theme, server data, the
// session from /api/auth/me, URL state, the command palette and the toaster.
export function Providers({ children }: { children: React.ReactNode }) {
  // One client per browser tab, never shared between server requests.
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: true } } }),
  );

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <NuqsAdapter>
            <CommandPaletteProvider>{children}</CommandPaletteProvider>
            <Toaster />
          </NuqsAdapter>
        </SessionProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
