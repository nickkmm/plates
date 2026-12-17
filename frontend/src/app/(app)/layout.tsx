import type { ReactNode } from "react";
import { OrderCommandSource } from "@/features/orders";
import { AppShell } from "@/features/shell";

// Every signed-in Next page renders inside the shell, whose Ctrl+K palette
// finds orders from any of them.
export default function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <AppShell>
      <OrderCommandSource />
      {children}
    </AppShell>
  );
}
