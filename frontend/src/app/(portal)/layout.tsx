import type { ReactNode } from "react";
import { PortalShell } from "@/features/portal";

export default function PortalLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <PortalShell>{children}</PortalShell>;
}
