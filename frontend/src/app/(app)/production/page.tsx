import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/(app)/production/loading";
import { ProductionScreen } from "@/features/production";

export const metadata: Metadata = {
  title: "Producción",
};

// The board reads its view, filters and wall display from the URL on the
// client, so it renders inside Suspense.
export default function ProductionPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ProductionScreen />
    </Suspense>
  );
}
