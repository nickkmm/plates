import type { Metadata } from "next";
import { DashboardScreen } from "@/features/dashboard";

export const metadata: Metadata = {
  title: "Inicio",
};

// "/": where every sign-in without ?next= lands.
export default function HomePage() {
  return <DashboardScreen />;
}
