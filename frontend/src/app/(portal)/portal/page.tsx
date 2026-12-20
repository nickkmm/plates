import type { Metadata } from "next";
import { PortalScreen } from "@/features/portal";

export const metadata: Metadata = {
  title: "Mi pedido",
};

export default function PortalPage() {
  return <PortalScreen />;
}
