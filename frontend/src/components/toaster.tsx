"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner } from "sonner";

// The app's one toast container, in the current theme and drawn with the
// tokens (sonner reads its colors from these variables). It takes pointer
// events even while a modal panel turns them off on the body, so a toast's
// Deshacer works over an open SidePanel.
export function Toaster({ label = "Notificaciones" }: { label?: string }) {
  const { resolvedTheme } = useTheme();

  return (
    <Sonner
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      containerAriaLabel={label}
      className="toaster pointer-events-auto [--normal-bg:var(--popover)]! [--normal-border:var(--border)]! [--normal-text:var(--popover-foreground)]!"
      toastOptions={{
        classNames: {
          // A 24px button with a 44px hit area (docs/FRONTEND.md, "UX principles", 2).
          actionButton:
            "relative! bg-ink-700! font-semibold! text-white! after:absolute after:inset-x-0 after:-inset-y-2.5 after:content-['']",
        },
      }}
    />
  );
}
