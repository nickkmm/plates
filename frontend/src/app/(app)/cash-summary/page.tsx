import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/(app)/cash-summary/loading";
import { CashSummaryScreen } from "@/features/cash-summary";

export const metadata: Metadata = {
  title: "Cuadre de caja",
};

// The screen reads its range from the URL on the client, so it renders
// inside Suspense.
export default function CashSummaryPage() {
  return (
    <Suspense fallback={<Loading />}>
      <CashSummaryScreen />
    </Suspense>
  );
}
