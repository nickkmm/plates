import type { Metadata } from "next";
import { PricesScreen } from "@/features/pricing";

export const metadata: Metadata = {
  title: "Precios",
};

export default function PricesPage() {
  return <PricesScreen />;
}
