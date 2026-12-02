import type { ReactNode } from "react";
import { AppShell } from "@/features/shell";

// Every signed-in Next page renders inside the shell.
export default function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <AppShell>{children}</AppShell>;
}
