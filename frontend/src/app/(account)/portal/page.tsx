import type { Metadata } from "next";
import { PortalScreen } from "@/features/portal";

export const metadata: Metadata = {
  title: "Portal",
};

export default function PortalPage() {
  return <PortalScreen />;
}
