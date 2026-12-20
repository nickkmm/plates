"use client";

import { AccountFrame } from "@/features/auth";
import { PortalHome } from "@/features/portal/components/portal-home";
import { useSession } from "@/lib/auth";

// /portal: the portal user's home, outside the staff shell. It asks nothing
// but /me (and the logout); staff go to / and a pending change goes first.
export function PortalScreen() {
  return (
    <AccountFrame home="/portal">
      <PortalCustomer />
    </AccountFrame>
  );
}

function PortalCustomer() {
  const session = useSession();
  if (session.status !== "authenticated" || !session.customer) return null;
  return <PortalHome customerName={session.customer.name} />;
}
